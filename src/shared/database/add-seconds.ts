/** SQL for a date moved by that many seconds, in the format of `toISOString`. */
export function addSeconds(date: string, seconds: string) {
  return `strftime('%Y-%m-%dT%H:%M:%fZ', ${date}, (${seconds}) || ' seconds')`;
}
