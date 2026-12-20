// Optional build-time switch for a deliberately disconnected demonstration.
// API authorisation is independent and always enforced on the server.
export function devicePreview() {
  return process.env.NEXT_PUBLIC_NORTHSTAR_DEVICE_ONLY === 'true'
}
