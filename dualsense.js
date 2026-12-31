// Standard DualSense wired report 0x02. WebHID supplies the report ID
// separately. Write motors and triggers together so they don't fight.
export function usbReport(strong, weak, force) {
  const bytes = new Uint8Array(47)
  bytes[0] = 0x0f // compatible vibration, actuator selection, R2 and L2
  bytes[2] = Math.round(255 * weak)
  bytes[3] = Math.round(255 * strong)
  for (const offset of [10, 21]) {
    bytes[offset] = force ? 1 : 5
    bytes[offset+1] = force ? 40 : 0
    bytes[offset+2] = force
  }
  return bytes
}

export function transport(device) {
  function supports(collections, reportId) {
    return collections.some(c => c.outputReports?.some(r => r.reportId === reportId) ||
      supports(c.children ?? [], reportId))
  }
  if (supports(device.collections ?? [], 0x31)) return 'Bluetooth'
  if (supports(device.collections ?? [], 0x02)) return 'USB'
  return null
}

// Sony's Bluetooth output packet carries the common actuator payload,
// a rotating sequence number and an IEEE CRC32 over the HID output frame.
export function bluetoothReport(common, sequence) {
  const packet = new Uint8Array(77)
  packet[0] = (sequence & 15) << 4
  packet[1] = 0x10
  packet.set(common, 2)
  let crc = 0xffffffff
  for (const byte of [0xa2, 0x31, ...packet.subarray(0,73)]) {
    crc ^= byte
    for (let i=0; i<8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  new DataView(packet.buffer).setUint32(73, ~crc, true)
  return packet
}

export function directMotor(device, onError) {
  const connection = transport(device)
  if (!connection) throw Error('DualSense output not available')
  let sequence = 0

  let strong = 0, weak = 0, force = 0, timer
  let queued, sending, failed = false
  function send() {
    if (failed) return
    queued = usbReport(strong, weak, force)
    if (!sending) sending = flush()
    return sending
  }
  async function flush() {
    try {
      while (queued) {
        const bytes = queued
        queued = null
        if (connection === 'Bluetooth') {
          await device.sendReport(0x31, bluetoothReport(bytes, sequence++))
        } else await device.sendReport(2, bytes)
      }
    } catch {
      failed = true
      clearTimeout(timer)
      onError()
    } finally { sending = null }
  }
  function reset() {
    clearTimeout(timer)
    strong = weak = force = 0
    return send()
  }
  return {
    device, connection,
    reset,
    resistance(value) {
      if (value === force) return
      force = value
      return send()
    },
    playEffect(type, effect) {
      clearTimeout(timer)
      strong = effect.strongMagnitude
      weak = effect.weakMagnitude
      // Direct output latches until another report. Release it even if the
      // animation stalls or the user turns rumble off during a test pulse.
      timer = setTimeout(() => {
        strong = weak = 0
        send()
      }, effect.duration)
      return send()
    }
  }
}
