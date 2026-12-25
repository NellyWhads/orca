import { separateOrcaName } from '../../../../shared/fork-identity/f-orca-identity'
/** Legacy relays used a fixed per-uid /tmp base when HOME exceeded sun_path (#10726); census must still find those sockets. */
export const SHORT_RELAY_SOCKET_DIR_PREFIX = `/tmp/${separateOrcaName('.orca-relay-')}`
