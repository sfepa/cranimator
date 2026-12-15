package md.cranimator.camera

import android.net.Uri
import android.os.SystemClock
import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import java.net.InetSocketAddress
import java.nio.ByteBuffer

/**
 * The phone listens; Cranimator (desktop app or the browser page) connects to ws://<phone address>:8765.
 * One computer at a time. The computer says who it is (?id=…&name=…). While it is connected and talking,
 * any other computer is refused (close code 4001 "busy:<name>"); the same computer may come back at any time.
 * Another one may take over only after 15 s of silence, or when the phone owner releases the phone (4003).
 *
 * Text messages are JSON, the same as the browser phone page uses.
 * Binary messages start with one byte: 1 = live preview JPEG, 2 = a piece of a full photo
 * (phone → computer); 3 = the overlay picture, WebP with transparency (computer → phone).
 */
class CamServer(port: Int, private val host: Host) : WebSocketServer(InetSocketAddress(port)) {

    interface Host {
        fun onClient(address: String, name: String, proto: Int)
        fun onRefused(name: String)
        fun onClientGone()
        fun onText(message: String)
        fun onBinary(data: ByteBuffer)
        fun onServerError(e: Exception)
    }

    @Volatile
    var client: WebSocket? = null
        private set

    @Volatile var ownerId = ""
        private set
    @Volatile var ownerName = ""
        private set
    @Volatile private var lastRx = 0L

    init {
        isReuseAddr = true
        connectionLostTimeout = 10
    }

    private fun param(h: ClientHandshake, k: String): String =
        try { Uri.parse("http://x" + h.resourceDescriptor).getQueryParameter(k) ?: "" } catch (_: Exception) { "" }

    override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {
        val id = param(handshake, "id")
        val name = param(handshake, "name").ifEmpty { conn.remoteSocketAddress?.address?.hostAddress ?: "a computer" }
        val old = client
        val alive = old != null && old.isOpen && SystemClock.elapsedRealtime() - lastRx < 15_000
        if (old != null && old !== conn && alive && (id.isEmpty() || id != ownerId)) {
            try { conn.close(4001, "busy:$ownerName") } catch (_: Exception) {}
            host.onRefused(name)
            return
        }
        client = conn
        ownerId = id
        ownerName = name
        lastRx = SystemClock.elapsedRealtime()
        if (old != null && old !== conn) {
            try { old.close(4002, "the same computer connected again") } catch (_: Exception) {}
        }
        host.onClient(conn.remoteSocketAddress?.address?.hostAddress ?: "", name, param(handshake, "proto").toIntOrNull() ?: 0)
    }

    /** the phone owner lets the computer go: another one may connect now */
    fun release() {
        val c = client ?: return
        ownerId = ""
        lastRx = 0L
        try { c.close(4003, "released on the phone") } catch (_: Exception) {}
    }

    override fun onClose(conn: WebSocket, code: Int, reason: String?, remote: Boolean) {
        if (conn === client) {
            client = null
            host.onClientGone()
        }
    }

    override fun onMessage(conn: WebSocket, message: String) {
        if (conn === client) { lastRx = SystemClock.elapsedRealtime(); host.onText(message) }
    }

    override fun onMessage(conn: WebSocket, message: ByteBuffer) {
        if (conn === client) { lastRx = SystemClock.elapsedRealtime(); host.onBinary(message) }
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
