use super::lines::{Property, unfolded};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Component {
    pub name: String,
    pub properties: Vec<Property>,
    pub children: Vec<Component>,
}

impl Component {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.to_owned(),
            properties: Vec::new(),
            children: Vec::new(),
        }
    }

    /// Every component at the top of `text`, usually one `VCALENDAR`.
    pub fn parse_all(text: &str) -> Vec<Component> {
        let mut open: Vec<Component> = Vec::new();
        let mut done = Vec::new();
        for property in unfolded(text)
            .iter()
            .filter_map(|line| Property::parse(line))
        {
            match property.name.as_str() {
                "BEGIN" => open.push(Component::new(&property.value.to_ascii_uppercase())),
                "END" => {
                    let Some(finished) = open.pop() else { continue };
                    match open.last_mut() {
                        Some(parent) => parent.children.push(finished),
                        None => done.push(finished),
                    }
                }
                _ => {
                    if let Some(current) = open.last_mut() {
                        current.properties.push(property);
                    }
                }
            }
        }
        done
    }

    pub fn get(&self, name: &str) -> Option<&Property> {
        self.properties
            .iter()
            .find(|property| property.name == name)
    }

    pub fn all<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a Property> {
        self.properties
            .iter()
            .filter(move |property| property.name == name)
    }

    pub fn text(&self, name: &str) -> Option<String> {
        self.get(name)
            .map(Property::text)
            .filter(|text| !text.trim().is_empty())
    }

    pub fn set(&mut self, property: Property) {
        match self
            .properties
            .iter()
            .position(|old| old.name == property.name)
        {
            Some(index) => {
                self.properties[index] = property.clone();
                let name = property.name;
                let mut seen = false;
                self.properties.retain(|old| {
                    let same = old.name == name;
                    let keep = !same || !seen;
                    seen |= same;
                    keep
                });
            }
            None => self.properties.push(property),
        }
    }

    pub fn remove(&mut self, name: &str) {
        self.properties.retain(|property| property.name != name);
    }

    pub fn events(&self) -> impl Iterator<Item = &Component> {
        self.children.iter().filter(|child| child.name == "VEVENT")
    }

    pub fn write(&self, out: &mut String) {
        Property::new("BEGIN", self.name.as_str()).write(out);
        for property in &self.properties {
            property.write(out);
        }
        for child in &self.children {
            child.write(out);
        }
        Property::new("END", self.name.as_str()).write(out);
    }

    pub fn written(&self) -> String {
        let mut out = String::new();
        self.write(&mut out);
        out
    }
}
