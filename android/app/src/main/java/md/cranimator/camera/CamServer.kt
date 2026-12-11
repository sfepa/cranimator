package md.cranimator.camera

import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import java.net.InetSocketAddress
import java.nio.ByteBuffer

/**
 * The phone listens; Cranimator (desktop app or the browser page) connects to ws://<phone address>:8765.
 * One computer at a time: a new connection replaces the old one.
 *
 * Text messages are JSON, the same as the browser phone page uses.
 * Binary messages start with one byte: 1 = live preview JPEG, 2 = a piece of a full photo
 * (phone → computer); 3 = the overlay picture, WebP with transparency (computer → phone).
 */
class CamServer(port: Int, private val host: Host) : WebSocketServer(InetSocketAddress(port)) {

    interface Host {
        fun onClient(address: String)
        fun onClientGone()
        fun onText(message: String)
        fun onBinary(data: ByteBuffer)
        fun onServerError(e: Exception)
    }

    @Volatile
    var client: WebSocket? = null
        private set

    init {
        isReuseAddr = true
        connectionLostTimeout = 10
    }

    override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {
        val old = client
        client = conn
        if (old != null && old !== conn) {
            try { old.close(1000, "another computer connected") } catch (_: Exception) {}
        }
        host.onClient(conn.remoteSocketAddress?.address?.hostAddress ?: "")
    }

    override fun onClose(conn: WebSocket, code: Int, reason: String?, remote: Boolean) {
        if (conn === client) {
            client = null
            host.onClientGone()
        }
    }

    override fun onMessage(conn: WebSocket, message: String) {
        if (conn === client) host.onText(message)
    }

    override fun onMessage(conn: WebSocket, message: ByteBuffer) {
        if (conn === client) host.onBinary(message)
    }

    override fun onError(conn: WebSocket?, ex: Exception) {
        if (conn == null) host.onServerError(ex)
    }

    override fun onStart() {}

    val connected: Boolean get() = client?.isOpen == true

    /** true while earlier data is still waiting to go out: skip a live frame then */
    fun busy(): Boolean = client?.hasBufferedData() ?: true

    fun sendText(s: String) {
        val c = client ?: return
        try { if (c.isOpen) c.send(s) } catch (_: Exception) {}
    }

    fun sendBin(kind: Int, data: ByteArray, off: Int = 0, len: Int = data.size): Boolean {
        val c = client ?: return false
        if (!c.isOpen) return false
        val bb = ByteBuffer.allocate(len + 1)
        bb.put(kind.toByte())
        bb.put(data, off, len)
        bb.flip()
        return try { c.send(bb); true } catch (_: Exception) { false }
    }
}
