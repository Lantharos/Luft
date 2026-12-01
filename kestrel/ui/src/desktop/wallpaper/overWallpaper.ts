import type Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';

export function stackOverWallpaper(group: Clutter.Actor, desktopLayer: Clutter.Actor, moved: (overVideo: boolean) => void = () => {}): () => void {
  const stack = () => {
    const video = global.get_window_actors().findLast(actor => actor.meta_window?.get_window_type() === Meta.WindowType.DESKTOP);
    const parent = video ? global.window_group : desktopLayer;
    if (group.get_parent() !== parent) {
      group.get_parent()?.remove_child(group);
      parent.add_child(group);
      moved(!!video);
    }
    if (video) global.window_group.set_child_above_sibling(group, video);
  };
  const restacked = global.display.connect('restacked', stack);
  stack();
  return () => global.display.disconnect(restacked);
}
