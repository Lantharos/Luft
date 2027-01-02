use gstreamer as gst;
use gstreamer::prelude::*;

use super::Track;

/// What is in the file that plays.
pub struct Streams {
    collection: gst::StreamCollection,
    /// The subtitles that come with the picture, shown or not.
    flowing: Option<String>,
}

fn id(stream: &gst::Stream) -> Option<String> {
    stream.stream_id().map(Into::into)
}

impl Streams {
    pub fn new(collection: gst::StreamCollection) -> Self {
        let mut streams = Self {
            collection,
            flowing: None,
        };
        streams.flowing = streams.first(gst::StreamType::TEXT);
        streams
    }

    fn of(&self, kind: gst::StreamType) -> impl Iterator<Item = gst::Stream> {
        self.collection
            .iter()
            .filter(move |stream| stream.stream_type().contains(kind))
    }

    fn texts(&self) -> impl Iterator<Item = gst::Stream> {
        self.of(gst::StreamType::TEXT).filter(|stream| {
            stream.caps().is_some_and(|caps| {
                caps.structure(0)
                    .is_some_and(|format| !format.name().starts_with("subpicture/"))
            })
        })
    }

    /// The subtitles that are text.
    pub fn tracks(&self) -> Vec<Track> {
        self.texts()
            .filter_map(|stream| {
                let tags = stream.tags();
                let tags = tags.as_ref();
                Some(Track {
                    id: id(&stream)?,
                    language: tags
                        .and_then(|tags| tags.get::<gst::tags::LanguageCode>())
                        .map(|code| code.get().to_owned())
                        .filter(|code| code != "und"),
                    title: tags
                        .and_then(|tags| tags.get::<gst::tags::Title>())
                        .map(|title| title.get().to_owned()),
                })
            })
            .collect()
    }

    fn first(&self, kind: gst::StreamType) -> Option<String> {
        self.of(kind)
            .find(|stream| stream.stream_flags().contains(gst::StreamFlags::SELECT))
            .or_else(|| self.of(kind).next())
            .as_ref()
            .and_then(id)
    }

    /// Has the pipeline read other subtitles, and says whether it has to.
    pub fn pick(&mut self, track: &str, pipeline: &gst::Element) -> bool {
        if self.flowing.as_deref() == Some(track) {
            return false;
        }
        self.flowing = Some(track.to_owned());
        let wanted: Vec<String> = [
            self.first(gst::StreamType::VIDEO),
            self.first(gst::StreamType::AUDIO),
            self.flowing.clone(),
        ]
        .into_iter()
        .flatten()
        .collect();
        pipeline.send_event(gst::event::SelectStreams::new(
            wanted.iter().map(String::as_str),
        ))
    }
}
