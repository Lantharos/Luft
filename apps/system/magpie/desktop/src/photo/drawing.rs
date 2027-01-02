use std::path::Path;
use std::sync::LazyLock;

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::{FontdbResolver, Options, Resolvers, Tree};

use super::Pixels;

/// The most pixels along a side, which every graphics card can show.
const LARGEST: f32 = 8192.0;

static FONTS: LazyLock<FontdbResolver> = LazyLock::new(FontdbResolver::system);

/// A picture made of shapes, which is sharp at any size.
pub struct Drawing {
    tree: Box<Tree>,
    pub width: f32,
    pub height: f32,
}

impl Drawing {
    pub(super) fn open(path: &Path) -> Result<Self, String> {
        let data = std::fs::read(path).map_err(|error| error.to_string())?;
        let options = Options {
            resources_dir: path.parent().map(Path::to_path_buf),
            ..Options::default()
        };
        let resolvers = Resolvers {
            font: &*FONTS,
            ..Resolvers::default()
        };
        let tree =
            Tree::from_data(&data, &options, &resolvers).map_err(|error| error.to_string())?;
        let size = tree.size();
        Ok(Self {
            width: size.width(),
            height: size.height(),
            tree: Box::new(tree),
        })
    }

    /// Draws it with this many pixels along its longer side.
    pub fn render(&self, longest: f32) -> Result<Pixels, String> {
        let natural = self.width.max(self.height);
        let scale = longest.clamp(1.0, LARGEST) / natural;
        let side = |length: f32| ((length * scale).round() as u32).max(1);
        let (width, height) = (side(self.width), side(self.height));
        let mut pixmap = Pixmap::new(width, height).ok_or("empty")?;
        let fitted = Transform::from_scale(width as f32 / self.width, height as f32 / self.height);
        resvg::render(&self.tree, fitted, &mut pixmap.as_mut());
        Ok(Pixels {
            width,
            height,
            rgba: pixmap.take(),
        })
    }
}
