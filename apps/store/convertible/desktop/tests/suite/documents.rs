use std::fs;
use std::io::Write;

use crate::common::{job, run, write_scene};
use convertible_lib::engine::job::Conflict;
use lopdf::Document;
use tempfile::tempdir;
use zip::write::SimpleFileOptions;

fn pdf_of(folder: &std::path::Path, name: &str, pictures: usize) -> std::path::PathBuf {
    let sources: Vec<_> = (0..pictures)
        .map(|index| {
            let path = folder.join(format!("{name}-{index}.png"));
            crate::common::scene(64 + index as u32, 48)
                .save(&path)
                .unwrap();
            path
        })
        .collect();
    let references: Vec<&std::path::Path> = sources.iter().map(|path| path.as_path()).collect();
    let output = run(&job(&references, folder, &format!("{name}.pdf"), "pdf")).unwrap();
    sources
        .iter()
        .for_each(|path| fs::remove_file(path).unwrap());
    output
}

fn pages(path: &std::path::Path) -> usize {
    Document::load(path).unwrap().get_pages().len()
}

#[test]
fn pictures_become_a_pdf_with_one_page_each() {
    let folder = tempdir().unwrap();
    assert_eq!(pages(&pdf_of(folder.path(), "album", 3)), 3);
}

#[test]
fn jpegs_stay_jpegs_inside_a_pdf() {
    let folder = tempdir().unwrap();
    let source = write_scene(folder.path(), 64, 48);
    let jpeg = run(&job(&[&source], folder.path(), "photo.jpg", "jpeg")).unwrap();
    let pdf = run(&job(&[&jpeg], folder.path(), "photo.pdf", "pdf")).unwrap();
    let original = fs::read(&jpeg).unwrap();
    let embedded = fs::read(&pdf).unwrap();
    assert!(
        embedded
            .windows(original.len())
            .any(|window| window == original)
    );
}

#[test]
fn pdfs_merge_and_split() {
    let folder = tempdir().unwrap();
    let first = pdf_of(folder.path(), "first", 2);
    let second = pdf_of(folder.path(), "second", 3);
    let merged = run(&job(&[&first, &second], folder.path(), "merged.pdf", "pdf")).unwrap();
    assert_eq!(pages(&merged), 5);
    let image = convertible_lib::engine::document::pdf::render_page(&merged, 4, 72).unwrap();
    assert!(image.width() > 10);

    let mut range = job(&[&merged], folder.path(), "part.pdf", "pdf");
    range.options.pages = "2-3,5".to_owned();
    assert_eq!(pages(&run(&range).unwrap()), 3);

    let mut split = job(&[&merged], folder.path(), "each.pdf", "pdf");
    split.options.split = true;
    let output = run(&split).unwrap();
    assert!(output.is_dir());
    for page in 1..=5 {
        let path = output.join(format!("merged {page}.pdf"));
        assert_eq!(pages(&path), 1);
        assert_eq!(rendered(&path), {
            convertible_lib::engine::document::pdf::render_page(&merged, page - 1, 72)
                .unwrap()
                .to_rgba8()
        });
    }
}

#[test]
fn splitting_leaves_a_folder_nobody_agreed_to_replace() {
    let folder = tempdir().unwrap();
    let source = pdf_of(folder.path(), "report", 2);
    let earlier = folder.path().join("report");
    fs::create_dir(&earlier).unwrap();
    fs::write(earlier.join("notes.txt"), "mine").unwrap();
    let mut split = job(&[&source], folder.path(), "report.pdf", "pdf");
    split.options.split = true;
    split.conflict = Conflict::Replace;
    let output = run(&split).unwrap();
    assert_eq!(output, folder.path().join("report (1)"));
    assert_eq!(fs::read(earlier.join("notes.txt")).unwrap(), b"mine");
}

#[test]
fn pages_become_pictures() {
    let folder = tempdir().unwrap();
    let source = pdf_of(folder.path(), "pages", 2);
    let mut render = job(&[&source], folder.path(), "pages.png", "png");
    render.options.dpi = 144;
    let output = run(&render).unwrap();
    assert!(output.is_dir());
    let mut files: Vec<_> = fs::read_dir(&output)
        .unwrap()
        .flatten()
        .map(|entry| entry.path())
        .collect();
    files.sort();
    let image = image::open(&files[0]).unwrap();
    assert_eq!((image.width(), image.height()), (96, 72));

    render.options.pages = "2".to_owned();
    let single = run(&render).unwrap();
    assert!(single.is_file());
    assert!(image::open(&single).is_ok());
}

#[test]
fn bad_page_ranges_are_refused() {
    let folder = tempdir().unwrap();
    let source = pdf_of(folder.path(), "pages", 2);
    let mut render = job(&[&source], folder.path(), "pages.png", "png");
    render.options.pages = "4".to_owned();
    assert!(run(&render).is_err());
}

const MARKDOWN: &str = "# Field notes\n\nThe tide came **in** early.\n\n- buoy\n- rope\n\n```\nlet x = 1;\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |\n";

#[test]
fn markdown_converts_to_html_text_and_pdf() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("notes.md");
    fs::write(&source, MARKDOWN).unwrap();
    let html =
        fs::read_to_string(run(&job(&[&source], folder.path(), "notes.html", "html")).unwrap())
            .unwrap();
    assert!(
        html.contains("<h1>Field notes</h1>")
            && html.contains("<strong>in</strong>")
            && html.contains("<table>")
    );
    let text =
        fs::read_to_string(run(&job(&[&source], folder.path(), "notes.txt", "txt")).unwrap())
            .unwrap();
    assert!(text.contains("The tide came in early.") && !text.contains('#'));
    let pdf = run(&job(&[&source], folder.path(), "notes.pdf", "pdf")).unwrap();
    assert_eq!(pages(&pdf), 1);
    let document = Document::load(&pdf).unwrap();
    let extracted = document.extract_text(&[1]).unwrap();
    assert!(
        extracted.contains("Field") && extracted.contains("early"),
        "{extracted}"
    );
}

#[test]
fn long_markdown_flows_over_pages() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("long.md");
    fs::write(
        &source,
        "A sentence that goes on for a while and wraps around. ".repeat(150),
    )
    .unwrap();
    let pdf = run(&job(&[&source], folder.path(), "long.pdf", "pdf")).unwrap();
    assert!(pages(&pdf) > 1);
}

fn rendered(path: &std::path::Path) -> image::RgbaImage {
    convertible_lib::engine::document::pdf::render_page(path, 0, 72)
        .unwrap()
        .to_rgba8()
}

#[test]
fn emoji_and_other_alphabets_use_an_installed_font() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("mixed.md");
    fs::write(
        &source,
        "# Ready \u{1F680}\n\n\u{6E2F}\u{306E}\u{706F}\u{308A} and `\u{2705} done`\n",
    )
    .unwrap();
    let pdf = run(&job(&[&source], folder.path(), "out.pdf", "pdf")).unwrap();
    let text = Document::load(&pdf).unwrap().extract_text(&[1]).unwrap();
    assert!(text.contains('\u{6E2F}'), "{text}");
    let coloured = rendered(&pdf)
        .pixels()
        .filter(|pixel| pixel[0].abs_diff(pixel[1]) > 60)
        .count();
    assert!(coloured > 10, "the emoji is drawn in colour");
}

#[test]
fn text_from_right_to_left_is_refused_rather_than_shown_out_of_order() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("hebrew.md");
    fs::write(&source, "\u{05E9}\u{05DC}\u{05D5}\u{05DD}").unwrap();
    let failure = run(&job(&[&source], folder.path(), "out.pdf", "pdf")).unwrap_err();
    assert!(failure.0.contains('"'), "{failure}");
    assert_eq!(crate::common::only_entries(folder.path()), ["hebrew.md"]);
}

#[test]
fn nothing_runs_past_the_edge_of_a_page() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("wide.md");
    let link = format!("https://example.com/{}", "path/".repeat(60));
    let kanji = "\u{6E2F}\u{306E}\u{706F}\u{308A}".repeat(60);
    let code = "let value = call(argument); ".repeat(12);
    fs::write(
        &source,
        format!(
            "See {link}\n\nNow {kanji}\n\n```\n\t{code}\n{}\n```\n",
            "x".repeat(300)
        ),
    )
    .unwrap();
    let pdf = run(&job(&[&source], folder.path(), "wide.pdf", "pdf")).unwrap();
    let page = rendered(&pdf);
    let margin = 50;
    for (x, _, pixel) in page.enumerate_pixels() {
        assert!(
            (margin..page.width() - margin).contains(&x) || pixel[3] < 40,
            "ink at {x}"
        );
    }
}

fn quadrants(folder: &std::path::Path, orientation: u8) -> std::path::PathBuf {
    let pixels = image::RgbImage::from_fn(64, 32, |x, y| {
        image::Rgb(match (x < 32, y < 16) {
            (true, true) => [230, 20, 20],
            (false, true) => [20, 230, 20],
            (true, false) => [20, 20, 230],
            (false, false) => [230, 230, 20],
        })
    });
    let mut exif = b"MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0".to_vec();
    exif.extend([orientation, 0, 0, 0, 0, 0, 0]);
    exif.extend(b"46.05N 14.5E");
    let mut bytes = Vec::new();
    let mut encoder = jpeg_encoder::Encoder::new(&mut bytes, 95);
    encoder.add_exif_metadata(&exif).unwrap();
    encoder
        .encode(pixels.as_raw(), 64, 32, jpeg_encoder::ColorType::Rgb)
        .unwrap();
    let path = folder.join(format!("photo-{orientation}.jpg"));
    fs::write(&path, bytes).unwrap();
    path
}

#[test]
fn photos_stand_upright_in_a_pdf_and_lose_their_location_on_request() {
    let folder = tempdir().unwrap();
    for orientation in 1..=8 {
        let photo = quadrants(folder.path(), orientation);
        let format = convertible_lib::engine::formats::by_id("jpeg").unwrap();
        let expected = convertible_lib::engine::image::decode::decode(&photo, format)
            .unwrap()
            .image
            .to_rgba8();
        let mut convert = job(&[&photo], folder.path(), "photo.pdf", "pdf");
        convert.options.keep_metadata = false;
        let pdf = run(&convert).unwrap();
        let page = rendered(&pdf);
        assert_eq!(page.width() > page.height(), orientation < 5);
        for (across, down) in [(1, 1), (3, 1), (1, 3), (3, 3)] {
            let shown = page.get_pixel(page.width() * across / 4, page.height() * down / 4);
            let wanted =
                expected.get_pixel(expected.width() * across / 4, expected.height() * down / 4);
            for channel in 0..3 {
                assert!(
                    shown[channel].abs_diff(wanted[channel]) < 40,
                    "orientation {orientation}: {shown:?} instead of {wanted:?}"
                );
            }
        }
        let bytes = fs::read(&pdf).unwrap();
        assert!(!bytes.windows(12).any(|window| window == b"46.05N 14.5E"));
    }
}

fn word_document(path: &std::path::Path) {
    let body = r#"<?xml version="1.0"?><w:document xmlns:w="w"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Plan &amp; budget</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:t xml:space="preserve"> then plain</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve"> # typed &lt;b&gt; *as is*</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>First item</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>"#;
    let mut writer = zip::ZipWriter::new(fs::File::create(path).unwrap());
    writer
        .start_file("word/document.xml", SimpleFileOptions::default())
        .unwrap();
    writer.write_all(body.as_bytes()).unwrap();
    writer.finish().unwrap();
}

#[test]
fn word_files_give_up_their_text() {
    let folder = tempdir().unwrap();
    let source = folder.path().join("plan.docx");
    word_document(&source);
    let markdown =
        fs::read_to_string(run(&job(&[&source], folder.path(), "plan.md", "md")).unwrap()).unwrap();
    assert!(markdown.contains("# Plan & budget"), "{markdown}");
    assert!(markdown.contains("**Bold** then plain"), "{markdown}");
    assert!(markdown.contains("- First item"), "{markdown}");
    let page =
        fs::read_to_string(run(&job(&[&source], folder.path(), "plan.html", "html")).unwrap())
            .unwrap();
    assert!(page.contains("<p># typed &lt;b&gt; *as is*</p>"), "{page}");
    assert!(markdown.contains("| A | B |"), "{markdown}");
}

#[test]
fn a_pdf_shows_wide_gamut_photos_in_their_colours() {
    use moxcms::{ColorProfile, Layout, TransformOptions};
    let folder = tempdir().unwrap();
    let mut colour = [200, 90, 60];
    let profile = ColorProfile::new_display_p3();
    let mut bytes = Vec::new();
    let mut encoder = jpeg_encoder::Encoder::new(&mut bytes, 95);
    encoder.add_icc_profile(&profile.encode().unwrap()).unwrap();
    encoder
        .encode(
            &colour.repeat(64 * 64),
            64,
            64,
            jpeg_encoder::ColorType::Rgb,
        )
        .unwrap();
    let photo = folder.path().join("wide.jpg");
    fs::write(&photo, bytes).unwrap();
    profile
        .create_in_place_transform_8bit(
            Layout::Rgb,
            &ColorProfile::new_srgb(),
            TransformOptions::default(),
        )
        .unwrap()
        .transform(&mut colour)
        .unwrap();
    let pdf = run(&job(&[&photo], folder.path(), "wide.pdf", "pdf")).unwrap();
    let shown = rendered(&pdf).get_pixel(24, 24).0;
    for channel in 0..3 {
        assert!(
            shown[channel].abs_diff(colour[channel]) <= 6,
            "{shown:?} instead of {colour:?}"
        );
    }
}
