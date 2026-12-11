// @ollupi/client: talks to an ollupi gateway. Framework-free; runs wherever
// a WebSocket does (renderer, Node, tests).
export { OllupiClient, type Inspector, type NotificationEvent } from './client'
export { RpcError, ConnectionClosedError, RequestTimeoutError, errorMessage } from './peer'
export { type Transport, type TransportEvents } from './transport'
