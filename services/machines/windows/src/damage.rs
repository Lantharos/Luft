//! What changed in a window's picture, as a few rectangles: past a handful
//! they become the one rectangle around them all, which costs less to copy
//! than tracking every little one.

use luft_machines::seamless::Rect;

const MOST: usize = 8;

#[derive(Clone, Default)]
pub struct Damage {
    rects: Vec<Rect>,
}

fn around(a: Rect, b: Rect) -> Rect {
    let x = a.x.min(b.x);
    let y = a.y.min(b.y);
    Rect {
        x,
        y,
        width: (a.x + a.width).max(b.x + b.width) - x,
        height: (a.y + a.height).max(b.y + b.height) - y,
    }
}

fn clipped(rect: Rect, width: i32, height: i32) -> Option<Rect> {
    let x = rect.x.clamp(0, width);
    let y = rect.y.clamp(0, height);
    let right = (rect.x + rect.width).clamp(0, width);
    let bottom = (rect.y + rect.height).clamp(0, height);
    (right > x && bottom > y).then_some(Rect {
        x,
        y,
        width: right - x,
        height: bottom - y,
    })
}

impl Damage {
    pub fn add(&mut self, rect: Rect) {
        if self
            .rects
            .iter()
            .any(|known| around(*known, rect) == *known)
        {
            return;
        }
        self.rects.retain(|known| around(*known, rect) != rect);
        self.rects.push(rect);
        if self.rects.len() > MOST {
            let all = self
                .rects
                .drain(..)
                .reduce(around)
                .expect("there are rects");
            self.rects.push(all);
        }
    }

    #[cfg(windows)]
    pub fn everything(&mut self, width: u32, height: u32) {
        self.rects.clear();
        self.rects.push(Rect {
            x: 0,
            y: 0,
            width: width as i32,
            height: height as i32,
        });
    }

    #[cfg(windows)]
    pub fn join(&mut self, other: &Self) {
        for rect in &other.rects {
            self.add(*rect);
        }
    }

    /// The rectangles inside a picture of this size, emptying the damage.
    pub fn take(&mut self, width: u32, height: u32) -> Vec<Rect> {
        self.rects
            .drain(..)
            .filter_map(|rect| clipped(rect, width as i32, height as i32))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: i32, y: i32, width: i32, height: i32) -> Rect {
        Rect {
            x,
            y,
            width,
            height,
        }
    }

    #[test]
    fn covered_rects_fold_and_many_become_one() {
        let mut damage = Damage::default();
        damage.add(rect(10, 10, 5, 5));
        damage.add(rect(0, 0, 40, 40));
        damage.add(rect(20, 20, 5, 5));
        assert_eq!(damage.take(100, 100), vec![rect(0, 0, 40, 40)]);
        for step in 0..9 {
            damage.add(rect(step * 10, 0, 5, 5));
        }
        assert_eq!(damage.take(60, 100), vec![rect(0, 0, 60, 5)]);
    }
}
