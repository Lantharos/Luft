export interface City { name: string; zone: string; }

export const CITIES: readonly City[] = [
  ['Prishtina', 'Europe/Belgrade'], ['Berlin', 'Europe/Berlin'], ['Zagreb', 'Europe/Zagreb'], ['Tirana', 'Europe/Tirane'],
  ['Skopje', 'Europe/Skopje'], ['Sarajevo', 'Europe/Sarajevo'], ['Ljubljana', 'Europe/Ljubljana'], ['Podgorica', 'Europe/Podgorica'],
  ['Belgrade', 'Europe/Belgrade'], ['Vienna', 'Europe/Vienna'], ['Zurich', 'Europe/Zurich'], ['Munich', 'Europe/Berlin'],
  ['Hamburg', 'Europe/Berlin'], ['Amsterdam', 'Europe/Amsterdam'], ['Brussels', 'Europe/Brussels'], ['Paris', 'Europe/Paris'],
  ['London', 'Europe/London'], ['Dublin', 'Europe/Dublin'], ['Lisbon', 'Europe/Lisbon'], ['Madrid', 'Europe/Madrid'],
  ['Barcelona', 'Europe/Madrid'], ['Rome', 'Europe/Rome'], ['Milan', 'Europe/Rome'], ['Athens', 'Europe/Athens'],
  ['Istanbul', 'Europe/Istanbul'], ['Sofia', 'Europe/Sofia'], ['Bucharest', 'Europe/Bucharest'], ['Budapest', 'Europe/Budapest'],
  ['Prague', 'Europe/Prague'], ['Warsaw', 'Europe/Warsaw'], ['Copenhagen', 'Europe/Copenhagen'], ['Stockholm', 'Europe/Stockholm'],
  ['Oslo', 'Europe/Oslo'], ['Helsinki', 'Europe/Helsinki'], ['Tallinn', 'Europe/Tallinn'], ['Riga', 'Europe/Riga'],
  ['Vilnius', 'Europe/Vilnius'], ['Kyiv', 'Europe/Kyiv'], ['Valletta', 'Europe/Malta'], ['Reykjavík', 'Atlantic/Reykjavik'],
  ['New York', 'America/New_York'], ['Toronto', 'America/Toronto'], ['Chicago', 'America/Chicago'], ['Denver', 'America/Denver'],
  ['Los Angeles', 'America/Los_Angeles'], ['San Francisco', 'America/Los_Angeles'], ['Vancouver', 'America/Vancouver'],
  ['Mexico City', 'America/Mexico_City'], ['São Paulo', 'America/Sao_Paulo'], ['Buenos Aires', 'America/Argentina/Buenos_Aires'],
  ['Bogotá', 'America/Bogota'], ['Lima', 'America/Lima'], ['Santiago', 'America/Santiago'], ['Honolulu', 'Pacific/Honolulu'],
  ['Anchorage', 'America/Anchorage'], ['Cairo', 'Africa/Cairo'], ['Lagos', 'Africa/Lagos'], ['Nairobi', 'Africa/Nairobi'],
  ['Johannesburg', 'Africa/Johannesburg'], ['Casablanca', 'Africa/Casablanca'], ['Dubai', 'Asia/Dubai'], ['Tehran', 'Asia/Tehran'],
  ['Karachi', 'Asia/Karachi'], ['Delhi', 'Asia/Kolkata'], ['Mumbai', 'Asia/Kolkata'], ['Dhaka', 'Asia/Dhaka'],
  ['Bangkok', 'Asia/Bangkok'], ['Jakarta', 'Asia/Jakarta'], ['Singapore', 'Asia/Singapore'], ['Hong Kong', 'Asia/Hong_Kong'],
  ['Shanghai', 'Asia/Shanghai'], ['Beijing', 'Asia/Shanghai'], ['Taipei', 'Asia/Taipei'], ['Seoul', 'Asia/Seoul'],
  ['Tokyo', 'Asia/Tokyo'], ['Manila', 'Asia/Manila'], ['Perth', 'Australia/Perth'], ['Sydney', 'Australia/Sydney'],
  ['Melbourne', 'Australia/Melbourne'], ['Auckland', 'Pacific/Auckland'],
].map(([name, zone]) => ({ name, zone }));

export const DEFAULT_CITIES: readonly City[] = ['Prishtina', 'Berlin', 'Zagreb', 'New York'].map(name => CITIES.find(city => city.name === name)!);
