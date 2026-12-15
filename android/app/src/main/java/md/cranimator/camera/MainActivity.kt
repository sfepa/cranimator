package md.cranimator.camera

import android.Manifest
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.camera2.CameraCaptureSession
import android.media.ExifInterface
import android.media.MediaActionSound
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.params.ColorSpaceTransform
import android.hardware.camera2.params.RggbChannelVector
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Range
import android.util.Size
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.Surface
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.nio.ByteBuffer
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

@androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
class MainActivity : ComponentActivity(), CamServer.Host {

    companion object {
        const val PORT = 8765
        // raised whenever the messages between Cranimator and the app change
        const val PROTO = 6
        const val GREEN = 0xFF30D158.toInt()
        const val RED = 0xFFFF3B30.toInt()
        const val MUTE = 0xFF9A9EA8.toInt()
        const val DIM_AFTER = 90_000L
        val WB_PRESETS = linkedMapOf(
            "daylight" to CaptureRequest.CONTROL_AWB_MODE_DAYLIGHT,
            "cloudy" to CaptureRequest.CONTROL_AWB_MODE_CLOUDY_DAYLIGHT,
            "shade" to CaptureRequest.CONTROL_AWB_MODE_SHADE,
            "incandescent" to CaptureRequest.CONTROL_AWB_MODE_INCANDESCENT,
            "fluorescent" to CaptureRequest.CONTROL_AWB_MODE_FLUORESCENT,
            "warm-fluorescent" to CaptureRequest.CONTROL_AWB_MODE_WARM_FLUORESCENT,
            "twilight" to CaptureRequest.CONTROL_AWB_MODE_TWILIGHT
        )
    }

    private lateinit var previewView: PreviewView
    private lateinit var addrText: TextView
    private lateinit var otherText: TextView
    private lateinit var statusText: TextView
    private lateinit var countText: TextView
    private lateinit var addrBox: LinearLayout
    private lateinit var capBtn: View
    private lateinit var flash: View
    // layers from Cranimator: Onion (this phone's own last photo, or a frame Cranimator sends) and Guides
    private lateinit var onionView: ImageView
    private lateinit var guidesView: ImageView
    private var onionOn = true
    private var guidesOn = true
    private var onionSrc = "none"
    private var ownBmp: Bitmap? = null
    private var imgBmp: Bitmap? = null
    private var photoTarget: Size? = null
    private var bestQuality = false
    private var photoMaxW = 0
    private var photoMaxH = 0
    // focus: tap the screen (or click the picture in Cranimator); the lock comes from Cranimator
    private var focusLock = false
    private var focusManual = false   // Manual: the focus stays where it was put (tap, click or slider)
    private lateinit var ring: View
    @Volatile private var frameW = 0
    @Volatile private var frameH = 0
    // shutter sound
    private val sound = MediaActionSound()
    private var soundOn = true
    // the screen dims itself after a while without a touch: the camera keeps working, a tap wakes it
    private var dimOn = true
    private var dimmed = false
    private lateinit var dimView: TextView
    private val dimTick = Runnable { goDim() }
    private var pings = 0

    private val main = Handler(Looper.getMainLooper())
    private val frameExec = Executors.newSingleThreadExecutor()
    private val shotExec = Executors.newSingleThreadExecutor()

    private var server: CamServer? = null
    private var serverError: String? = null
    private var clientAddr = ""
    private var clientName = ""
    // what the computer and this app can do together: the same number = everything works
    private var clientProto = PROTO
    // this phone, for Cranimator: so a computer can tell when another phone answers at the same address
    private val devId: String by lazy {
        val p = getPreferences(MODE_PRIVATE)
        p.getString("devId", null) ?: java.util.UUID.randomUUID().toString().also { p.edit().putString("devId", it).apply() }
    }

    private var camera: Camera? = null
    private var imageCapture: ImageCapture? = null
    private var fallbackFrames = false
    private var photoW = 0
    private var photoH = 0

    // exposure, focus and white balance: "manual" freezes the values the camera uses right now
    private var aeManual = false
    private var afManual = false
    private var awbManual = false
    // white balance: "auto", "lock", "preset" (a light source) or "pick" (colour gains from a picked grey point)
    private var wb = "auto"
    private var wbPreset = ""
    private var wbGains: RggbChannelVector? = null
    private var wbXform: ColorSpaceTransform? = null
    @Volatile private var curGains: RggbChannelVector? = null
    @Volatile private var curXform: ColorSpaceTransform? = null
    private var gainsOk = false          // the phone takes colour gains (manual post-processing)
    private var awbModes = IntArray(0)
    private var expNs = 0L
    private var iso = 0
    private var focus = 0f
    @Volatile private var curExp = 0L
    @Volatile private var curIso = 0
    @Volatile private var curFocus = 0f
    private var manualSensor = false
    private var expRange: Range<Long>? = null
    private var isoRange: Range<Int>? = null
    private var minFocus = 0f
    private var hasAf = false       // the lens can focus by itself (tap to focus works)
    private var manualLens = false  // the lens distance can be set (the slider, an exact locked distance)

    private val pending = AtomicInteger(0)
    @Volatile private var lastFrameAt = 0L
    private var shots = 0
    private var lastTrigger = 0L

    private val askCamera = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) startCamera()
        else setStatus("Camera access is needed. Allow it in Settings → Apps → Cranimator Camera → Permissions.", RED)
    }

    // ---------------------------------------------------------------- life cycle

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        buildUi()
        hideBars()
        startServer()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera()
        else askCamera.launch(Manifest.permission.CAMERA)
        main.post(addrTick)
        main.post(pingTick)
        sound.load(MediaActionSound.SHUTTER_CLICK)
    }

    override fun onResume() {
        super.onResume()
        hideBars()
        if (::dimView.isInitialized) poke()
    }

    // ---------------------------------------------------------------- dimming

    private fun poke() {
        main.removeCallbacks(dimTick)
        if (dimmed) wake()
        if (dimOn) main.postDelayed(dimTick, DIM_AFTER)
    }

    private fun goDim() {
        if (!dimOn || dimmed) return
        dimmed = true
        dimView.visibility = View.VISIBLE
        window.attributes = window.attributes.apply { screenBrightness = 0.01f }
    }

    private fun wake() {
        dimmed = false
        dimView.visibility = View.GONE
        window.attributes = window.attributes.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
    }

    /** any touch keeps the screen awake; the touch that wakes a dimmed screen does nothing else */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) {
            val was = dimmed
            if (::dimView.isInitialized) poke()
            if (was) return true
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        try { server?.stop(500) } catch (_: Exception) {}
        server = null
        frameExec.shutdown()
        sound.release()
        shotExec.shutdown()
        super.onDestroy()
    }

    private fun hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE)
        }
    }

    // ---------------------------------------------------------------- screen

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun label(size: Float, color: Int, bold: Boolean = false): TextView = TextView(this).apply {
        textSize = size
        setTextColor(color)
        if (bold) typeface = Typeface.DEFAULT_BOLD
    }

    private fun buildUi() {
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.BLACK)

        previewView = PreviewView(this).apply {
            scaleType = PreviewView.ScaleType.FIT_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
        root.addView(previewView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        previewView.setOnTouchListener { v, e ->
            if (e.action == MotionEvent.ACTION_UP) { focusAtView(e.x, e.y); v.performClick() }
            true
        }

        onionView = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER; alpha = 0.5f; visibility = View.GONE }
        root.addView(onionView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        guidesView = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER; visibility = View.GONE }
        root.addView(guidesView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        // information panel, top left; tap it to fold the address away
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(12))
            background = GradientDrawable().apply { cornerRadius = dp(12).toFloat(); setColor(0xCC16171B.toInt()) }
        }
        val title = label(14f, Color.WHITE, true).apply { text = "cranimator camera" }
        addrBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val addrHint = label(12f, MUTE).apply { text = "Phone address — type it into Cranimator:" }
        addrText = label(34f, Color.WHITE, true).apply { typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD); text = "…" }
        otherText = label(12f, MUTE)
        addrBox.addView(addrHint)
        addrBox.addView(addrText)
        addrBox.addView(otherText)
        statusText = label(14f, MUTE).apply { setPadding(0, dp(6), 0, 0); maxWidth = dp(360) }
        countText = label(12f, MUTE)
        panel.addView(title)
        panel.addView(addrBox)
        panel.addView(statusText)
        panel.addView(countText)
        panel.setOnClickListener { addrBox.visibility = if (addrBox.visibility == View.VISIBLE) View.GONE else View.VISIBLE }
        panel.setOnLongClickListener {
            val s = server
            if (s != null && s.connected) {
                s.release()
                Toast.makeText(this, "Phone released: another computer can connect now", Toast.LENGTH_LONG).show()
            }
            true
        }
        root.addView(panel, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.START).apply { setMargins(dp(12), dp(12), 0, 0) })

        // Capture button, right side
        val side = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
        capBtn = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(RED)
                setStroke(dp(5), Color.WHITE)
            }
            isClickable = true
            contentDescription = "Capture"
            setOnClickListener { trigger() }
        }
        side.addView(capBtn, LinearLayout.LayoutParams(dp(92), dp(92)))
        side.addView(label(13f, Color.WHITE, true).apply { text = "Capture"; gravity = Gravity.CENTER; setPadding(0, dp(6), 0, 0) })
        side.addView(label(11f, MUTE).apply { text = "or a volume button"; gravity = Gravity.CENTER })
        // options: toggle buttons, lit (yellow) when on — the same look as the buttons in Cranimator
        val YEL = 0xFFFFD60A.toInt()
        fun toggle(t: String, on0: Boolean, onTap: (Boolean) -> Unit): TextView {
            var on = on0
            return label(13f, Color.WHITE, true).apply {
                text = t
                gravity = Gravity.CENTER
                setPadding(dp(6), dp(9), dp(6), dp(9))
                isClickable = true
                fun look() {
                    setTextColor(if (on) YEL else MUTE)
                    background = GradientDrawable().apply {
                        cornerRadius = dp(10).toFloat()
                        setColor(if (on) 0xE0262614.toInt() else 0xCC16171B.toInt())
                        setStroke(dp(if (on) 2 else 1), if (on) YEL else 0xFF3B3F48.toInt())
                    }
                    contentDescription = t + if (on) " on" else " off"
                }
                look()
                setOnClickListener { on = !on; look(); onTap(on) }
            }
        }
        val onionBtn = toggle("Onion", onionOn) { onionOn = it; showOnion() }
        val guidesBtn = toggle("Guides", guidesOn) {
            guidesOn = it
            guidesView.visibility = if (guidesOn && guidesView.drawable != null) View.VISIBLE else View.GONE
        }
        soundOn = getPreferences(MODE_PRIVATE).getBoolean("sound", true)
        val soundBtn = toggle("Sound", soundOn) {
            soundOn = it
            getPreferences(MODE_PRIVATE).edit().putBoolean("sound", soundOn).apply()
        }
        dimOn = getPreferences(MODE_PRIVATE).getBoolean("dim", true)
        val dimBtn = toggle("Dim", dimOn) {
            dimOn = it
            getPreferences(MODE_PRIVATE).edit().putBoolean("dim", dimOn).apply()
            poke()
        }
        fun pair(a: View, b: View) = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(a, LinearLayout.LayoutParams(dp(74), ViewGroup.LayoutParams.WRAP_CONTENT))
            addView(b, LinearLayout.LayoutParams(dp(74), ViewGroup.LayoutParams.WRAP_CONTENT).apply { leftMargin = dp(8) })
        }
        side.addView(pair(onionBtn, guidesBtn), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(18) })
        side.addView(pair(soundBtn, dimBtn), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) })
        root.addView(side, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.END or Gravity.CENTER_VERTICAL).apply { setMargins(0, 0, dp(24), 0) })

        ring = View(this).apply {
            background = GradientDrawable().apply { setColor(Color.TRANSPARENT); setStroke(dp(2), Color.WHITE); cornerRadius = dp(6).toFloat() }
            alpha = 0f; isClickable = false
        }
        root.addView(ring, FrameLayout.LayoutParams(dp(70), dp(70)))
        flash = View(this).apply { setBackgroundColor(Color.WHITE); alpha = 0f; isClickable = false }
        root.addView(flash, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        dimView = TextView(this).apply {
            setBackgroundColor(Color.BLACK)
            setTextColor(0xFF6E727A.toInt())
            textSize = 14f
            gravity = Gravity.CENTER
            text = "Screen dimmed to save battery\nThe camera keeps working · tap to wake"
            visibility = View.GONE
        }
        root.addView(dimView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        setContentView(root)
        updateStatus()
        poke()
    }

    private fun setStatus(t: String, color: Int) {
        statusText.text = t
        statusText.setTextColor(color)
    }

    private fun updateStatus() {
        // connected: fold the address away so the panel doesn't cover the picture; lost: show it again
        addrBox.visibility = if (server?.connected == true && serverError == null) View.GONE else View.VISIBLE
        val err = serverError
        when {
            err != null -> setStatus("Cannot wait for Cranimator: $err", RED)
            server?.connected == true -> setStatus("Connected: $clientName\nOther computers are refused. Hold this panel to release the phone." +
                (if (clientProto < PROTO) "\nCranimator on the computer is older than this app: some functions may not work. Update Cranimator."
                 else if (clientProto > PROTO) "\nThis app is older than Cranimator on the computer: some functions may not work. Update Cranimator Camera." else ""), GREEN)
            else -> setStatus("Waiting for Cranimator… In Cranimator open Project → Phone as a camera and enter this address. The phone and the computer must be on the same Wi-Fi.", MUTE)
        }
    }

    private fun addresses(): List<String> = try {
        NetworkInterface.getNetworkInterfaces().toList()
            .filter { it.isUp && !it.isLoopback && !it.name.startsWith("rmnet") && !it.name.startsWith("ccmni") && !it.name.startsWith("dummy") && !it.name.startsWith("tun") }
            .sortedBy { if (it.name.startsWith("wlan") || it.name.startsWith("swlan") || it.name.startsWith("ap")) 0 else 1 }
            .flatMap { ni -> ni.inetAddresses.toList().filterIsInstance<Inet4Address>().mapNotNull { it.hostAddress } }
            .distinct()
    } catch (_: Exception) {
        emptyList()
    }

    private val addrTick = object : Runnable {
        override fun run() {
            val a = addresses()
            addrText.text = a.firstOrNull() ?: "no Wi-Fi"
            otherText.text = if (a.size > 1) "also: " + a.drop(1).joinToString("  ") else if (a.isEmpty()) "Connect the phone to Wi-Fi or switch on its hotspot." else ""
            main.postDelayed(this, 3000)
        }
    }

    /** a sign of life every 2 s, so Cranimator can tell a quiet link from a dead one */
    private val pingTick = object : Runnable {
        override fun run() {
            server?.let { if (it.connected) it.sendText("{\"t\":\"ping\"}") }
            // the battery, for Cranimator, every 10 s
            if (pings++ % 5 == 0) server?.let { if (it.connected) sendBattery() }
            main.postDelayed(this, 2000)
        }
    }

    // ---------------------------------------------------------------- remote capture

    private fun trigger() {
        val now = SystemClock.elapsedRealtime()
        if (now - lastTrigger < 400) return
        lastTrigger = now
        val s = server
        if (s == null || !s.connected) {
            Toast.makeText(this, "Not connected to Cranimator", Toast.LENGTH_SHORT).show()
            return
        }
        s.sendText("{\"t\":\"capture\"}")
        capBtn.animate().scaleX(0.85f).scaleY(0.85f).setDuration(80).withEndAction {
            capBtn.animate().scaleX(1f).scaleY(1f).setDuration(120).start()
        }.start()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_CAMERA,
            KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_HEADSETHOOK -> {
                if (event.repeatCount == 0) trigger()
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) return true
        return super.onKeyUp(keyCode, event)
    }

    // ---------------------------------------------------------------- connection

    private fun startServer() {
        try {
            server = CamServer(PORT, this).also { it.start() }
        } catch (e: Exception) {
            serverError = e.message ?: e.toString()
        }
    }

    override fun onClient(address: String, name: String, proto: Int) {
        main.post {
            clientAddr = address
            clientName = name
            clientProto = proto
            updateStatus()
            sendHello()
            sendBattery()
        }
    }

    override fun onRefused(name: String) {
        main.post {
            Toast.makeText(this, "$name tried to connect — refused: this phone works with $clientName. Hold the panel to release the phone.", Toast.LENGTH_LONG).show()
        }
    }

    override fun onClientGone() {
        main.post {
            guidesView.setImageDrawable(null)
            guidesView.visibility = View.GONE
            imgBmp = null
            onionSrc = "none"
            showOnion()
            updateStatus()
        }
    }

    override fun onServerError(e: Exception) {
        main.post {
            serverError = e.message ?: e.toString()
            updateStatus()
        }
    }

    override fun onText(message: String) {
        main.post { handle(message) }
    }

    override fun onBinary(data: ByteBuffer) {
        if (data.remaining() < 2) return
        val kind = data.get().toInt()
        if (kind != 3 && kind != 4) return
        val bytes = ByteArray(data.remaining())
        data.get(bytes)
        frameExec.execute {
            val bmp = try { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) } catch (_: Exception) { null }
            if (bmp != null) main.post {
                if (kind == 3) {
                    guidesView.setImageBitmap(bmp)
                    guidesView.visibility = if (guidesOn) View.VISIBLE else View.GONE
                } else {
                    imgBmp = bmp
                    onionSrc = "image"
                    showOnion()
                }
            }
        }
    }

    private fun handle(message: String) {
        val m = try { JSONObject(message) } catch (_: Exception) { return }
        when (m.optString("t")) {
            "shoot" -> shoot(m.optString("id"))
            "onionOp" -> {
                onionView.alpha = (m.optDouble("v", 50.0) / 100.0).toFloat().coerceIn(0f, 1f)
            }
            "onion" -> {
                onionSrc = m.optString("src", "none")
                showOnion()
            }
            "quality" -> {
                val best = m.optString("v") == "best"
                if (best != bestQuality) {
                    bestQuality = best
                    if (camera != null && pending.get() == 0) startCamera()
                }
            }
            "photoRes" -> {
                val w = m.optInt("w")
                val h = m.optInt("h")
                if (w > 0 && h > 0) {
                    val t = Size(maxOf(w, h), minOf(w, h))
                    if (t != photoTarget) {
                        photoTarget = t
                        if (camera != null && pending.get() == 0) startCamera()
                    }
                }
            }
            "set" -> {
                val c = m.optJSONObject("c") ?: return
                val err = applySet(c)
                sendSettings(err)
                main.postDelayed({ sendSettings(null) }, 500)
            }
            "focus" -> focusAtFrame(m.optDouble("x", 0.5).toFloat(), m.optDouble("y", 0.5).toFloat())
            "focusLock" -> setFocusLock(m.optBoolean("v"))
            "wb" -> {
                val mode = m.optString("mode", "auto")
                val p = m.optString("preset")
                if (mode == "preset" && WB_PRESETS.containsKey(p)) { wb = "preset"; wbPreset = p }
                else wb = if (mode == "lock") "lock" else "auto"
                apply3A()
                sendSettings(null)
            }
            "wbPick" -> pickWhite(m.optDouble("fr", 1.0).toFloat(), m.optDouble("fb", 1.0).toFloat())
            "reset" -> {
                aeManual = false; afManual = false; awbManual = false; focusLock = false; focusManual = false; wb = "auto"
                camera?.cameraControl?.cancelFocusAndMetering()
                camera?.cameraControl?.setZoomRatio(1f)
                camera?.cameraControl?.setExposureCompensationIndex(0)
                apply3A()
                main.postDelayed({ sendHello() }, 400)
            }
            "bye" -> try { server?.client?.close(1000, "bye") } catch (_: Exception) {}
        }
    }

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    } catch (_: Exception) {
        ""
    }

    private fun sendHello() {
        val s = server ?: return
        if (!s.connected || camera == null) return
        val o = JSONObject()
            .put("t", "hello")
            .put("label", "${Build.MANUFACTURER} ${Build.MODEL} (app)")
            .put("app", "android")
            .put("dev", devId)
            .put("version", versionName())
            .put("proto", PROTO)
            .put("caps", capsJson())
            .put("settings", settingsJson())
            .put("photoSrc", "photo")
        if (photoW > 0) o.put("photo", JSONObject().put("w", photoW).put("h", photoH))
        if (photoMaxW > 0) o.put("photoMax", JSONObject().put("w", photoMaxW).put("h", photoMaxH))
        s.sendText(o.toString())
    }

    private fun sendSettings(err: String?) {
        val o = JSONObject().put("t", "settings").put("settings", settingsJson())
        if (err != null) o.put("err", err)
        server?.sendText(o.toString())
    }

    // ---------------------------------------------------------------- camera

    private fun displayRotation(): Int = try {
        @Suppress("DEPRECATION")
        (getSystemService(WINDOW_SERVICE) as WindowManager).defaultDisplay.rotation
    } catch (_: Exception) {
        Surface.ROTATION_90
    }

    private fun startCamera() {
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            val provider = try { future.get() } catch (e: Exception) {
                setStatus("Camera error: ${e.message}", RED); return@addListener
            }
            val rot = displayRotation()
            val ratio = AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY

            val previewBuilder = Preview.Builder()
                .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(ratio).build())
                .setTargetRotation(rot)
            // read what the automatic exposure and focus are doing, so "lock" can freeze exactly these values
            Camera2Interop.Extender(previewBuilder).setSessionCaptureCallback(object : CameraCaptureSession.CaptureCallback() {
                override fun onCaptureCompleted(session: CameraCaptureSession, request: CaptureRequest, result: TotalCaptureResult) {
                    result.get(CaptureResult.SENSOR_EXPOSURE_TIME)?.let { curExp = it }
                    result.get(CaptureResult.SENSOR_SENSITIVITY)?.let { curIso = it }
                    result.get(CaptureResult.LENS_FOCUS_DISTANCE)?.let { curFocus = it }
                    result.get(CaptureResult.COLOR_CORRECTION_GAINS)?.let { curGains = it }
                    result.get(CaptureResult.COLOR_CORRECTION_TRANSFORM)?.let { curXform = it }
                }
            })
            val preview = previewBuilder.build()
            preview.setSurfaceProvider(previewView.surfaceProvider)

            val ic = ImageCapture.Builder()
                .setCaptureMode(if (bestQuality) ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY else ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                .setResolutionSelector(ResolutionSelector.Builder()
                    .setAspectRatioStrategy(ratio)
                    .setResolutionStrategy(photoTarget?.let { ResolutionStrategy(it, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER) }
                        ?: ResolutionStrategy.HIGHEST_AVAILABLE_STRATEGY)
                    .build())
                .setTargetRotation(rot)
                .setJpegQuality(95)
                .build()

            val analysis = ImageAnalysis.Builder()
                .setResolutionSelector(ResolutionSelector.Builder()
                    .setAspectRatioStrategy(ratio)
                    .setResolutionStrategy(ResolutionStrategy(Size(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
                    .build())
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                .setTargetRotation(rot)
                .build()
            analysis.setAnalyzer(frameExec) { img -> liveFrame(img) }

            provider.unbindAll()
            val cam = try {
                fallbackFrames = false
                provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, ic, analysis)
            } catch (e: Exception) {
                // some phones cannot run three camera streams at once: send the on-screen picture instead
                try {
                    provider.unbindAll()
                    fallbackFrames = true
                    provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, ic)
                } catch (e2: Exception) {
                    setStatus("Cannot open the camera: ${e2.message}", RED); return@addListener
                }
            }
            camera = cam
            imageCapture = ic
            readCharacteristics(cam)
            ic.resolutionInfo?.let {
                val r = it.resolution
                if (it.rotationDegrees % 180 == 0) { photoW = r.width; photoH = r.height } else { photoW = r.height; photoH = r.width }
            }
            apply3A()
            main.removeCallbacks(screenFrames)
            if (fallbackFrames) main.post(screenFrames)
            sendHello()
        }, ContextCompat.getMainExecutor(this))
    }

    private fun readCharacteristics(cam: Camera) {
        try {
            val info = Camera2CameraInfo.from(cam.cameraInfo)
            val caps = info.getCameraCharacteristic(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)
            manualSensor = caps?.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR) == true
            gainsOk = caps?.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_POST_PROCESSING) == true
            awbModes = info.getCameraCharacteristic(CameraCharacteristics.CONTROL_AWB_AVAILABLE_MODES) ?: IntArray(0)
            expRange = info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE)
            isoRange = info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE)
            minFocus = info.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE) ?: 0f
            val af = info.getCameraCharacteristic(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: IntArray(0)
            hasAf = minFocus > 0f && af.contains(CameraCharacteristics.CONTROL_AF_MODE_AUTO)
            manualLens = minFocus > 0f && af.contains(CameraCharacteristics.CONTROL_AF_MODE_OFF)
            val sizes = info.getCameraCharacteristic(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)?.getOutputSizes(ImageFormat.JPEG)
            if (sizes != null && sizes.isNotEmpty()) {
                val four3 = sizes.filter { Math.abs(maxOf(it.width, it.height).toDouble() / minOf(it.width, it.height) - 4.0 / 3.0) < 0.02 }
                val best = (if (four3.isNotEmpty()) four3 else sizes.toList()).maxByOrNull { it.width.toLong() * it.height }
                if (best != null) { photoMaxW = maxOf(best.width, best.height); photoMaxH = minOf(best.width, best.height) }
            }
        } catch (_: Exception) {
            manualSensor = false
        }
    }

    private fun rng(min: Double, max: Double, step: Double): JSONObject =
        JSONObject().put("min", min).put("max", max).put("step", step)

    /** the same shape as a browser camera's getCapabilities(), so Cranimator builds its usual controls */
    private fun capsJson(): JSONObject {
        val c = JSONObject()
        val cam = camera ?: return c
        val modes = JSONArray().put("continuous").put("manual")
        c.put("exposureMode", modes)
        val er = expRange
        val ir = isoRange
        if (manualSensor && er != null && ir != null) {
            // exposure time in units of 100 µs, as browsers report it; at most 1/10 s
            c.put("exposureTime", rng(er.lower / 100_000.0, minOf(er.upper, 100_000_000L) / 100_000.0, 0.1))
            c.put("iso", rng(ir.lower.toDouble(), minOf(ir.upper, 3200).toDouble(), 1.0))
        }
        val es = cam.cameraInfo.exposureState
        if (es.isExposureCompensationSupported) {
            val st = es.exposureCompensationStep.toDouble()
            c.put("exposureCompensation", rng(es.exposureCompensationRange.lower * st, es.exposureCompensationRange.upper * st, st))
        }
        if (hasAf) c.put("focusMode", JSONArray().put("continuous").put("manual"))
        if (manualLens) c.put("focusDistance", rng(0.0, minFocus.toDouble(), 0.01))
        c.put("whiteBalanceMode", JSONArray().put("continuous").put("manual"))
        val pre = JSONArray()
        for ((k, v) in WB_PRESETS) if (awbModes.contains(v)) pre.put(k)
        c.put("wbPresets", pre)
        c.put("wbGains", gainsOk)
        cam.cameraInfo.zoomState.value?.let {
            if (it.maxZoomRatio > it.minZoomRatio) c.put("zoom", rng(it.minZoomRatio.toDouble(), it.maxZoomRatio.toDouble(), 0.1))
        }
        return c
    }

    private fun settingsJson(): JSONObject {
        val o = JSONObject()
        o.put("exposureMode", if (aeManual) "manual" else "continuous")
        o.put("focusMode", if (focusManual) "manual" else "continuous")
        o.put("focusLock", focusLock)
        o.put("whiteBalanceMode", if (wb == "auto") "continuous" else "manual")
        o.put("wb", wb)
        o.put("wbPreset", wbPreset)
        camera?.let { cam ->
            cam.cameraInfo.zoomState.value?.let { o.put("zoom", it.zoomRatio.toDouble()) }
            val es = cam.cameraInfo.exposureState
            if (es.isExposureCompensationSupported) o.put("exposureCompensation", es.exposureCompensationIndex * es.exposureCompensationStep.toDouble())
        }
        val e = if (aeManual && expNs > 0) expNs else curExp
        if (e > 0) o.put("exposureTime", e / 100_000.0)
        val i = if (aeManual && iso > 0) iso else curIso
        if (i > 0) o.put("iso", i)
        o.put("focusDistance", (if (afManual) focus else curFocus).toDouble())
        if (photoW > 0) { o.put("width", photoW); o.put("height", photoH) }
        return o
    }

    private fun applySet(c: JSONObject): String? {
        val cam = camera ?: return "the camera is not ready"
        var err: String? = null
        c.optString("exposureMode").takeIf { it.isNotEmpty() }?.let {
            aeManual = it == "manual"
            if (aeManual) { expNs = curExp; iso = curIso }
        }
        c.optString("focusMode").takeIf { it.isNotEmpty() }?.let {
            if (it == "manual") { if (!focusManual) holdFocus() }
            else { focusManual = false; focusLock = false; afManual = false; cam.cameraControl.cancelFocusAndMetering() }
        }
        c.optString("whiteBalanceMode").takeIf { it.isNotEmpty() }?.let {
            if (it == "manual") { if (wb == "auto") wb = "lock" } else wb = "auto"
        }
        if (c.has("exposureTime")) {
            expNs = (c.getDouble("exposureTime") * 100_000).toLong()
            if (iso <= 0) iso = curIso
            aeManual = true
        }
        if (c.has("iso")) {
            iso = c.getDouble("iso").toInt()
            if (expNs <= 0) expNs = curExp
            aeManual = true
        }
        if ((c.has("exposureTime") || c.has("iso")) && !manualSensor) err = "this phone does not allow setting exposure time or ISO; exposure is locked instead"
        if (c.has("focusDistance") && !focusLock && manualLens) {
            focus = c.getDouble("focusDistance").toFloat()
            afManual = true
            focusManual = true
        }
        if (c.has("zoom")) cam.cameraControl.setZoomRatio(c.getDouble("zoom").toFloat())
        if (c.has("exposureCompensation")) {
            val st = cam.cameraInfo.exposureState.exposureCompensationStep.toDouble()
            if (st > 0) cam.cameraControl.setExposureCompensationIndex(Math.round(c.getDouble("exposureCompensation") / st).toInt())
        }
        apply3A()
        return err
    }

    private fun apply3A() {
        val cam = camera ?: return
        val b = CaptureRequestOptions.Builder()
        if (aeManual) {
            if (manualSensor && expNs > 0 && iso > 0) {
                b.setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_OFF)
                b.setCaptureRequestOption(CaptureRequest.SENSOR_EXPOSURE_TIME, expNs)
                b.setCaptureRequestOption(CaptureRequest.SENSOR_SENSITIVITY, iso)
            } else {
                b.setCaptureRequestOption(CaptureRequest.CONTROL_AE_LOCK, true)
            }
        }
        if (afManual) {
            b.setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF)
            b.setCaptureRequestOption(CaptureRequest.LENS_FOCUS_DISTANCE, focus)
        }
        when (wb) {
            "lock" -> b.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_LOCK, true)
            "preset" -> WB_PRESETS[wbPreset]?.let { b.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_MODE, it) }
            "pick" -> {
                val g = wbGains
                val x = wbXform
                if (g != null && x != null) {
                    b.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_MODE, CaptureRequest.CONTROL_AWB_MODE_OFF)
                    b.setCaptureRequestOption(CaptureRequest.COLOR_CORRECTION_MODE, CaptureRequest.COLOR_CORRECTION_MODE_TRANSFORM_MATRIX)
                    b.setCaptureRequestOption(CaptureRequest.COLOR_CORRECTION_GAINS, g)
                    b.setCaptureRequestOption(CaptureRequest.COLOR_CORRECTION_TRANSFORM, x)
                }
            }
        }
        try {
            Camera2CameraControl.from(cam.cameraControl).setCaptureRequestOptions(b.build())
        } catch (_: Exception) {}
    }

    // ---------------------------------------------------------------- pictures

    /** live picture for Cranimator: small JPEGs, ~15 per second, skipped while a photo is on its way */
    private fun liveFrame(img: ImageProxy) {
        try {
            val s = server ?: return
            val now = SystemClock.elapsedRealtime()
            if (!s.connected || pending.get() > 0 || now - lastFrameAt < 66 || s.busy()) return
            lastFrameAt = now
            var bmp = img.toBitmap()
            val r = img.imageInfo.rotationDegrees
            if (r != 0) {
                val m = Matrix()
                m.postRotate(r.toFloat())
                bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            }
            frameW = bmp.width; frameH = bmp.height
            sendJpeg(s, bmp)
        } catch (_: Exception) {
        } finally {
            img.close()
        }
    }

    private fun sendJpeg(s: CamServer, bmp: Bitmap) {
        val out = ByteArrayOutputStream(150_000)
        bmp.compress(Bitmap.CompressFormat.JPEG, 72, out)
        s.sendBin(1, out.toByteArray())
    }

    /** used only when the phone cannot run the separate live stream */
    private val screenFrames = object : Runnable {
        override fun run() {
            val s = server
            if (s != null && s.connected && pending.get() == 0 && !s.busy()) {
                val b = previewView.bitmap
                if (b != null) frameExec.execute {
                    try {
                        val k = 1280f / maxOf(b.width, b.height)
                        val small = if (k < 1f) Bitmap.createScaledBitmap(b, (b.width * k).toInt(), (b.height * k).toInt(), true) else b
                        frameW = small.width; frameH = small.height
                        sendJpeg(s, small)
                    } catch (_: Exception) {}
                }
            }
            main.postDelayed(this, 100)
        }
    }

    private fun shoot(id: String) {
        val ic = imageCapture
        if (ic == null) {
            server?.sendText(JSONObject().put("t", "photo-error").put("id", id).put("msg", "the camera is not ready").toString())
            return
        }
        pending.incrementAndGet()
        val t0 = SystemClock.elapsedRealtime()
        val buf = ByteArrayOutputStream(8_000_000)
        val opts = ImageCapture.OutputFileOptions.Builder(buf).build()
        ic.takePicture(opts, shotExec, object : ImageCapture.OnImageSavedCallback {
            override fun onCaptureStarted() {
                // the picture is being exposed now: Cranimator may let the animator move the puppet
                server?.sendText(JSONObject().put("t", "taken").put("id", id).toString())
                if (soundOn) sound.play(MediaActionSound.SHUTTER_CLICK)
                main.post { blink() }
            }

            override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                val bytes = buf.toByteArray()
                sendPhoto(id, bytes, SystemClock.elapsedRealtime() - t0)
                pending.decrementAndGet()
                keepOwn(bytes)
            }

            override fun onError(exception: ImageCaptureException) {
                pending.decrementAndGet()
                server?.sendText(JSONObject().put("t", "photo-error").put("id", id).put("msg", exception.message ?: "the photo failed").toString())
            }
        })
    }

    private fun sendPhoto(id: String, b: ByteArray, ms: Long) {
        val s = server ?: return
        s.sendText(JSONObject().put("t", "photo").put("id", id).put("size", b.size).put("mime", "image/jpeg").put("ms", ms).toString())
        val chunk = 256 * 1024
        var o = 0
        while (o < b.size) {
            val n = minOf(chunk, b.size - o)
            if (!s.sendBin(2, b, o, n)) break
            o += n
        }
        s.sendText(JSONObject().put("t", "photo-end").put("id", id).toString())
        main.post {
            shots++
            countText.text = "Photos sent: $shots · last ${"%.1f".format(b.size / 1048576.0)} MB"
        }
    }

    private fun showOnion() {
        val b = when (onionSrc) { "own" -> ownBmp; "image" -> imgBmp; else -> null }
        if (b != null) onionView.setImageBitmap(b) else onionView.setImageDrawable(null)
        onionView.visibility = if (onionOn && b != null) View.VISIBLE else View.GONE
    }

    /** a small copy of the photo just taken, upright, for the onion skin */
    private fun keepOwn(jpeg: ByteArray) {
        try {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, o)
            var k = 1
            while (maxOf(o.outWidth, o.outHeight) / (k * 2) >= 1280) k *= 2
            var b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, BitmapFactory.Options().apply { inSampleSize = k }) ?: return
            val deg = when (ExifInterface(ByteArrayInputStream(jpeg)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90
                ExifInterface.ORIENTATION_ROTATE_180 -> 180
                ExifInterface.ORIENTATION_ROTATE_270 -> 270
                else -> 0
            }
            if (deg != 0) {
                val m = Matrix()
                m.postRotate(deg.toFloat())
                b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true)
            }
            val bmp = b
            main.post {
                ownBmp = bmp
                onionSrc = "own"
                showOnion()
            }
        } catch (_: Exception) {}
    }

    // ---------------------------------------------------------------- focus

    /** a point of the picture Cranimator shows (0..1 of the upright live frame) → the same point on screen */
    private fun focusAtFrame(x: Float, y: Float) {
        val vw = previewView.width.toFloat()
        val vh = previewView.height.toFloat()
        if (vw <= 0f || vh <= 0f) return
        val fw = if (frameW > 0) frameW.toFloat() else 4f
        val fh = if (frameH > 0) frameH.toFloat() else 3f
        val k = minOf(vw / fw, vh / fh)
        val dw = fw * k
        val dh = fh * k
        focusAtView((vw - dw) / 2 + x * dw, (vh - dh) / 2 + y * dh)
    }

    /** in Manual: focus on a point of the screen, and the focus stays there */
    private fun focusAtView(x: Float, y: Float) {
        val cam = camera ?: return
        if (!focusManual) return   // Auto: a tap never touches the focus (no accidents)
        if (focusLock) {
            Toast.makeText(this, "Focus is locked in Cranimator", Toast.LENGTH_SHORT).show()
            return
        }
        showRing(x, y, Color.WHITE)
        if (afManual) { afManual = false; apply3A() }   // let the lens move
        val b = FocusMeteringAction.Builder(previewView.meteringPointFactory.createPoint(x, y), FocusMeteringAction.FLAG_AF).disableAutoCancel()
        val f = try { cam.cameraControl.startFocusAndMetering(b.build()) } catch (_: Exception) { return }
        sendSettings(null)
        f.addListener({
            val ok = try { f.get().isFocusSuccessful } catch (_: Exception) { false }
            showRing(x, y, if (ok) GREEN else RED)
            server?.sendText(JSONObject().put("t", "focused").put("ok", ok).toString())
            // phones that can set the lens distance: keep exactly this distance (the slider shows it);
            // the others keep their autofocus held on this point until Auto is chosen
            if (manualLens) main.postDelayed({
                if (focusManual && !afManual) { focus = curFocus; afManual = true; apply3A() }
                sendSettings(null)
            }, 250)
        }, ContextCompat.getMainExecutor(this))
    }

    /** Pick: the desktop measured a grey point in the live picture; new gains make it neutral */
    private fun pickWhite(fr: Float, fb: Float) {
        val base = (if (wb == "pick") wbGains else null) ?: curGains
        val x = (if (wb == "pick") wbXform else null) ?: curXform
        if (!gainsOk || base == null || x == null) {
            sendSettings("this phone does not allow setting colour gains")
            return
        }
        wbGains = RggbChannelVector(base.red * fr.coerceIn(0.25f, 4f), base.greenEven, base.greenOdd, base.blue * fb.coerceIn(0.25f, 4f))
        wbXform = x
        wb = "pick"
        apply3A()
        sendSettings(null)
    }

    /** Manual without a new point: keep the focus where it is now */
    private fun holdFocus() {
        focusManual = true
        if (manualLens) { focus = curFocus; afManual = true }
        else {
            val cam = camera ?: return
            val vw = previewView.width.toFloat()
            val vh = previewView.height.toFloat()
            if (vw > 0f && vh > 0f) try {
                cam.cameraControl.startFocusAndMetering(FocusMeteringAction.Builder(
                    previewView.meteringPointFactory.createPoint(vw / 2, vh / 2), FocusMeteringAction.FLAG_AF).disableAutoCancel().build())
            } catch (_: Exception) {}
        }
    }

    /** Lock: nothing changes the focus (taps, clicks, the slider) until Auto or Manual is chosen in Cranimator */
    private fun setFocusLock(on: Boolean) {
        focusLock = on
        if (on && !focusManual) holdFocus()
        apply3A()
        sendSettings(null)
    }

    private fun showRing(x: Float, y: Float, color: Int) {
        (ring.background as? GradientDrawable)?.setStroke(dp(2), color)
        ring.x = x - ring.width / 2f
        ring.y = y - ring.height / 2f
        ring.animate().cancel()
        ring.alpha = 1f
        ring.animate().alpha(0f).setStartDelay(900).setDuration(400).start()
    }

    private fun sendBattery() {
        val i: Intent = try {
            ContextCompat.registerReceiver(this, null, IntentFilter(Intent.ACTION_BATTERY_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED)
        } catch (_: Exception) { null } ?: return
        val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
        if (level < 0 || scale <= 0) return
        val st = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val ch = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL
        server?.sendText(JSONObject().put("t", "battery").put("v", level * 100 / scale).put("ch", ch).toString())
    }

    private fun blink() {
        flash.animate().cancel()
        flash.alpha = 0.7f
        flash.animate().alpha(0f).setDuration(250).start()
    }
}
