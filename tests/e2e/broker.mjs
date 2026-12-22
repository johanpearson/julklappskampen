// Lokal MQTT-server för testerna.
import { Aedes } from 'aedes';
import { createServer } from 'node:http';
import { WebSocketServer, createWebSocketStream } from 'ws';

const broker = await Aedes.createBroker();
// Härma en opålitlig publik server: ungefär vart åttonde meddelande försvinner.
broker.authorizeForward = (_, packet) => (packet.topic.startsWith('julklappskampen/') && Math.random() < .12 ? null : packet);

const server = createServer((_, res) => res.end('ok'));
new WebSocketServer({ server }).on('connection', (ws, req) => broker.handle(createWebSocketStream(ws), req));
server.listen(Number(process.argv[2]), '127.0.0.1');
