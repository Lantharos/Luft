use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Declared {
    Switch,
    Choice,
    Text,
}

#[derive(Deserialize, Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    Seconds,
    Milliseconds,
    Pixels,
}

#[derive(Deserialize, Clone, Debug, PartialEq)]
pub enum Condition {
    #[serde(rename = "in")]
    In(Vec<Json>),
    #[serde(rename = "not")]
    Not(Vec<Json>),
    #[serde(rename = "above")]
    Above(f64),
    #[serde(rename = "not-above")]
    NotAbove(f64),
}

impl Condition {
    pub fn holds(&self, value: &Json) -> bool {
        match self {
            Self::In(values) => values.contains(value),
            Self::Not(values) => !values.contains(value),
            Self::Above(limit) => value.as_f64().is_some_and(|number| number > *limit),
            Self::NotAbove(limit) => value.as_f64().is_some_and(|number| number <= *limit),
        }
    }
}

#[derive(Deserialize, Clone, Debug)]
pub struct Choice {
    pub value: Json,
    pub label: Option<String>,
    pub name: Option<String>,
    pub note: Option<String>,
    #[serde(default)]
    pub when: HashMap<String, Condition>,
    #[serde(default)]
    pub set: serde_json::Map<String, Json>,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
pub struct Range {
    pub min: f64,
    pub max: f64,
}

#[derive(Deserialize, Debug)]
pub struct Setting {
    pub id: String,
    pub page: Option<String>,
    pub title: Option<String>,
    pub name: Option<String>,
    #[serde(default)]
    pub developer: bool,
    #[serde(rename = "type")]
    pub declared: Option<Declared>,
    pub key: Option<String>,
    pub unit: Option<Unit>,
    pub range: Option<Range>,
    pub system: Option<String>,
    pub service: Option<String>,
    #[serde(default)]
    pub options: Vec<Choice>,
}
