// The addresses of this computer that phones may be able to reach, the most likely one first. The big screen puts that one in the QR code.
import os from 'node:os';

const WIFI = /wi-?fi|wlan|wireless|^wl|^en0$/i;
// Networks that only exist inside a laptop (WSL, VirtualBox, Docker), or that belong to a VPN: no phone can get there
const INSIDE = /vethernet|hyper-v|wsl|virtualbox|vmware|vmnet|docker|virbr|^br-|^veth|vpn|tailscale|zerotier|^zt|hamachi|nordlynx|wireguard|^wg\d|^u?tun\d|^tap|^ppp/i;

function rank(name, address) {
  if (/^192\.168\.137\./.test(address)) return 0; // the hotspot of a Windows laptop is on: then the phones are there
  if (INSIDE.test(name) || /^(169\.254|192\.168\.56)\./.test(address)) return 3; // 169.254 = no network found, 192.168.56 = VirtualBox
  return WIFI.test(name) ? 1 : 2;
}

export function lanUrls(port, networks = os.networkInterfaces()) {
  const all = Object.entries(networks).flatMap(([name, list]) => (list || []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => [rank(name, i.address), `http://${i.address}:${port}`]));
  return all.sort((a, b) => a[0] - b[0]).map(([, url]) => url);
}
