/** For example, "1:30", or "1:05:09" with hours. */
export function formatTime(totalSeconds: number) {
  const { hours, minutes, seconds } = splitTime(totalSeconds);
  const paddedSeconds = padNumber(seconds);
  return hours === 0
    ? `${minutes}:${paddedSeconds}`
    : `${hours}:${padNumber(minutes)}:${paddedSeconds}`;
}

export function splitTime(totalSeconds: number) {
  return {
    hours: Math.floor(totalSeconds / 3_600),
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
  };
}

function padNumber(value: number) {
  return String(value).padStart(2, '0');
}
