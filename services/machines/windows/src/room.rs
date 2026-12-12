//! Room in the memory shared with the computer running the machine: whole
//! pages handed out first come first served, and merged again as they return.

const PAGE: u64 = 4096;

pub struct Room {
    free: Vec<(u64, u64)>,
}

impl Room {
    pub fn new(size: u64) -> Self {
        Self {
            free: vec![(0, size / PAGE * PAGE)],
        }
    }

    pub fn take(&mut self, length: u64) -> Option<u64> {
        let length = length.div_ceil(PAGE) * PAGE;
        let index = self.free.iter().position(|(_, free)| *free >= length)?;
        let (offset, free) = self.free[index];
        if free == length {
            self.free.remove(index);
        } else {
            self.free[index] = (offset + length, free - length);
        }
        Some(offset)
    }

    pub fn give(&mut self, offset: u64, length: u64) {
        let length = length.div_ceil(PAGE) * PAGE;
        let index = self.free.partition_point(|(start, _)| *start < offset);
        self.free.insert(index, (offset, length));
        if index + 1 < self.free.len() && offset + length == self.free[index + 1].0 {
            self.free[index].1 += self.free.remove(index + 1).1;
        }
        if index > 0 && self.free[index - 1].0 + self.free[index - 1].1 == offset {
            self.free[index - 1].1 += self.free.remove(index).1;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returned_pages_merge_so_large_pictures_fit_again() {
        let mut room = Room::new(16 * PAGE);
        let a = room.take(4 * PAGE).unwrap();
        let b = room.take(PAGE + 1).unwrap();
        let c = room.take(4 * PAGE).unwrap();
        assert_eq!((a, b, c), (0, 4 * PAGE, 6 * PAGE));
        assert_eq!(room.take(7 * PAGE), None);
        room.give(a, 4 * PAGE);
        room.give(c, 4 * PAGE);
        room.give(b, PAGE + 1);
        assert_eq!(room.take(16 * PAGE), Some(0));
    }
}
