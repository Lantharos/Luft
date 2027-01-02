use adler::Type;
use pulldown_cmark::{Options, Parser, html::push_html};
use scraper::{ElementRef, Html};
use serde::Serialize;
use url::Url;

const DEEPEST: usize = 80;

#[derive(Serialize, Type, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum BlockKind {
    Heading,
    Paragraph,
    Item,
    Code,
    Quote,
}

/// A piece of a paragraph that looks the same throughout.
#[derive(Serialize, Type, Clone, PartialEq, Debug)]
pub struct Span {
    pub text: String,
    #[serde(flatten)]
    look: Look,
}

#[derive(Serialize, Type, Clone, Default, PartialEq, Debug)]
struct Look {
    #[serde(skip_serializing_if = "is_false")]
    strong: bool,
    #[serde(skip_serializing_if = "is_false")]
    emphasis: bool,
    #[serde(skip_serializing_if = "is_false")]
    code: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    href: Option<String>,
}

#[derive(Serialize, Type, Clone, PartialEq, Debug)]
pub struct Block {
    pub kind: BlockKind,
    /// How many lists it's in.
    #[serde(skip_serializing_if = "is_zero")]
    pub depth: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub number: Option<u64>,
    pub spans: Vec<Span>,
}

fn is_false(value: &bool) -> bool {
    !value
}

fn is_zero(value: &usize) -> bool {
    *value == 0
}

#[derive(Clone)]
struct Place {
    kind: BlockKind,
    depth: usize,
    look: Look,
}

#[derive(Default)]
struct Reader {
    blocks: Vec<Block>,
    spans: Vec<Span>,
    marker: Option<Option<u64>>,
}

impl Reader {
    fn write(&mut self, text: &str, place: &Place) {
        if place.kind == BlockKind::Code {
            return self.add(text, &Look::default());
        }
        let mut words = text.split_whitespace().peekable();
        if text.starts_with(char::is_whitespace) {
            self.space(&place.look);
        }
        while let Some(word) = words.next() {
            self.add(word, &place.look);
            if words.peek().is_some() || text.ends_with(char::is_whitespace) {
                self.space(&place.look);
            }
        }
    }

    fn add(&mut self, text: &str, look: &Look) {
        match self.spans.last_mut() {
            Some(last) if last.look == *look => last.text.push_str(text),
            _ => self.spans.push(Span {
                text: text.to_owned(),
                look: look.clone(),
            }),
        }
    }

    fn space(&mut self, look: &Look) {
        if self
            .spans
            .last()
            .is_some_and(|last| !last.text.ends_with(char::is_whitespace))
        {
            self.add(" ", look);
        }
    }

    fn finish(&mut self, place: &Place) {
        while let Some(last) = self.spans.last_mut() {
            last.text.truncate(last.text.trim_end().len());
            if !last.text.is_empty() {
                break;
            }
            self.spans.pop();
        }
        if self.spans.is_empty() {
            return;
        }
        let marker = self.marker.take();
        self.blocks.push(Block {
            kind: marker.map_or(place.kind, |_| BlockKind::Item),
            depth: place.depth,
            number: marker.flatten(),
            spans: std::mem::take(&mut self.spans),
        });
    }

    fn list(&mut self, list: ElementRef, place: &Place, left: usize) {
        let mut number = (list.value().name() == "ol").then(|| {
            list.attr("start")
                .and_then(|start| start.parse().ok())
                .unwrap_or(1)
        });
        let place = Place {
            depth: place.depth + 1,
            ..place.clone()
        };
        for item in list.child_elements() {
            self.marker = Some(number);
            self.children(item, &place, left);
            self.finish(&place);
            self.marker = None;
            number = number.map(|number| number + 1);
        }
    }

    fn children(&mut self, element: ElementRef, place: &Place, left: usize) {
        for child in element.children() {
            if let Some(text) = child.value().as_text() {
                self.write(text, place);
            } else if let Some(child) = ElementRef::wrap(child)
                && left > 0
            {
                self.element(child, place, left - 1);
            }
        }
    }

    fn element(&mut self, element: ElementRef, place: &Place, left: usize) {
        let mut inner = place.clone();
        match element.value().name() {
            "head" | "script" | "style" | "noscript" | "template" | "svg" | "iframe" | "object" => {
                return;
            }
            "br" => return self.add("\n", &place.look),
            "strong" | "b" => inner.look.strong = true,
            "em" | "i" => inner.look.emphasis = true,
            "code" => inner.look.code = true,
            "a" => {
                inner.look.href = element
                    .attr("href")
                    .and_then(|href| Url::parse(href).ok())
                    .filter(|url| matches!(url.scheme(), "https" | "http" | "mailto"))
                    .map(String::from);
            }
            "ul" | "ol" => {
                self.finish(place);
                return self.list(element, place, left);
            }
            "html" | "body" | "span" | "small" | "sub" | "sup" | "u" | "s" | "del" => {}
            name => {
                self.finish(place);
                inner.kind = match name {
                    "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => BlockKind::Heading,
                    "pre" => BlockKind::Code,
                    "blockquote" => BlockKind::Quote,
                    _ => place.kind,
                };
                self.children(element, &inner, left);
                return self.finish(&inner);
            }
        }
        self.children(element, &inner, left);
    }
}

pub fn html(source: &str) -> Vec<Block> {
    let mut reader = Reader::default();
    let place = Place {
        kind: BlockKind::Paragraph,
        depth: 0,
        look: Look::default(),
    };
    reader.element(Html::parse_fragment(source).root_element(), &place, DEEPEST);
    reader.finish(&place);
    reader.blocks
}

pub fn markdown(source: &str) -> Vec<Block> {
    let mut page = String::new();
    push_html(
        &mut page,
        Parser::new_ext(source, Options::ENABLE_STRIKETHROUGH),
    );
    html(&page)
}

/// Text without any formatting, where an empty line starts a paragraph.
pub fn plain(source: &str) -> Vec<Block> {
    source
        .split("\n\n")
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(|text| Block {
            kind: BlockKind::Paragraph,
            depth: 0,
            number: None,
            spans: vec![Span {
                text: text.to_owned(),
                look: Look::default(),
            }],
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn read(blocks: &[Block]) -> Value {
        json!(blocks)
    }

    #[test]
    fn keeps_links_and_emphasis_inside_a_paragraph() {
        assert_eq!(
            read(&html(
                "<p>Read\n   the <a href=\"https://luft.computer/\">big <b>guide</b></a>, or run <code>luft</code>.</p> "
            )),
            json!([{"kind":"paragraph","spans":[
                {"text":"Read the "},
                {"text":"big ","href":"https://luft.computer/"},
                {"text":"guide","strong":true,"href":"https://luft.computer/"},
                {"text":", or run "},
                {"text":"luft","code":true},
                {"text":"."},
            ]}])
        );
    }

    #[test]
    fn numbers_nested_lists() {
        assert_eq!(
            read(&markdown(
                "# News\n\n3. One\n\n   More on it\n4. Two\n   - Inner\n\n> Said\n\n```\na  b\n c\n```\n"
            )),
            json!([
                {"kind":"heading","spans":[{"text":"News"}]},
                {"kind":"item","depth":1,"number":3,"spans":[{"text":"One"}]},
                {"kind":"paragraph","depth":1,"spans":[{"text":"More on it"}]},
                {"kind":"item","depth":1,"number":4,"spans":[{"text":"Two"}]},
                {"kind":"item","depth":2,"spans":[{"text":"Inner"}]},
                {"kind":"quote","spans":[{"text":"Said"}]},
                {"kind":"code","spans":[{"text":"a  b\n c"}]},
            ])
        );
    }

    #[test]
    fn drops_scripts_and_unsafe_links() {
        assert_eq!(
            read(&markdown(
                "Hi <script>alert(1)</script> [there](javascript:alert(1))"
            )),
            json!([{"kind":"paragraph","spans":[{"text":"Hi there"}]}])
        );
    }
}
