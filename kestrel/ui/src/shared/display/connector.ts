export function connectorOf(index: number): string {
  const manager = global.backend.get_monitor_manager();
  return manager.get_monitors()?.find(monitor => manager.get_monitor_for_connector(monitor.get_connector()) === index)?.get_connector() ?? `${index}`;
}
