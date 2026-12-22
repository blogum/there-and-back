// Runs in the page before the app. Replaces navigator.bluetooth with a bike that replays
// packets captured from a real bike, on a loop.
window.installFakeBike = ({ name, service, characteristic, packets, period }) => {
  const missing = () => new DOMException('No such service', 'NotFoundError');
  const view = (hex) =>
    new DataView(Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16)).buffer);
  let timer = 0;
  let i = 0;
  const ch = Object.assign(new EventTarget(), {
    value: null,
    async startNotifications() {
      clearInterval(timer);
      timer = setInterval(() => {
        if (window.fakeBike.silent) return;
        ch.value = view(packets[Math.min(i++, packets.length - 1)]);
        ch.dispatchEvent(new Event('characteristicvaluechanged'));
      }, period);
      return ch;
    },
  });
  const device = Object.assign(new EventTarget(), { id: 'fake', name });
  const server = {
    connected: false,
    async connect() {
      if (window.fakeBike.unreachable) throw new DOMException('Out of range', 'NetworkError');
      server.connected = true;
      return server;
    },
    disconnect() {
      clearInterval(timer);
      if (!server.connected) return;
      server.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
    async getPrimaryService(uuid) {
      if (uuid !== service) throw missing();
      return {
        async getCharacteristic(c) {
          if (c !== characteristic) throw missing();
          return ch;
        },
      };
    },
  };
  device.gatt = server;
  window.fakeBike = { silent: false, unreachable: false, cancel: false, off: false, drop: () => server.disconnect() };
  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true,
    value: {
      getAvailability: async () => !window.fakeBike.off,
      async requestDevice() {
        if (window.fakeBike.cancel || window.fakeBike.off) throw new DOMException('User cancelled', 'NotFoundError');
        return device;
      },
    },
  });
};
