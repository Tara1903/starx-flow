package com.starxflow.desktop

import com.sun.jna.Native
import com.sun.jna.Pointer
import com.sun.jna.Structure
import com.sun.jna.platform.win32.User32
import com.sun.jna.platform.win32.WinDef
import com.sun.jna.platform.win32.WinUser
import com.sun.jna.win32.StdCallLibrary
import java.awt.CheckboxMenuItem
import java.awt.Color as AwtColor
import java.awt.GraphicsEnvironment
import java.awt.MenuItem
import java.awt.PopupMenu
import java.awt.SystemTray
import java.awt.TrayIcon
import java.awt.Window
import java.awt.image.BufferedImage
import java.io.File

/**
 * Isolated Win32 native chrome helper for borderless StarX Flow desktop window (D-L10).
 *
 * - Strictly opt-out via `-Dstarx.win32Chrome=false` and no-ops cleanly on macOS/Linux.
 * - Restores `WS_THICKFRAME | WS_MAXIMIZEBOX | WS_MINIMIZEBOX | WS_SYSMENU` on undecorated AWT/Compose
 *   windows so Windows 11 Snap Assist (`Win+Arrows`), native shadow, resize grips, and taskbar-safe
 *   maximize work WITHOUT a classic title bar and WITHOUT fragile `GWLP_WNDPROC` JVM crash hooks!
 * - Attempts `DwmSetWindowAttribute(DWMWA_WINDOW_CORNER_PREFERENCE = 33, DWMWCP_ROUND = 2)` for crisp
 *   Windows 11 rounded corners when supported.
 */
object Win32WindowChrome {
    private const val DWMWA_WINDOW_CORNER_PREFERENCE = 33
    private const val DWMWCP_ROUND = 2
    private const val SWP_NOSIZE = 0x0001
    private const val SWP_NOMOVE = 0x0002
    private const val SWP_NOZORDER = 0x0004
    private const val SWP_FRAMECHANGED = 0x0020

    private interface Dwmapi : StdCallLibrary {
        fun DwmSetWindowAttribute(hwnd: WinDef.HWND, dwAttribute: Int, pvAttribute: IntArray, cbAttribute: Int): Int

        companion object {
            val INSTANCE: Dwmapi? by lazy {
                runCatching { Native.load("dwmapi", Dwmapi::class.java) }.getOrNull()
            }
        }
    }

    @Volatile var lastStatus: String = "not-applied"
        private set

    fun isEnabled(): Boolean =
        System.getProperty("os.name").lowercase().contains("win") &&
            System.getProperty("starx.win32Chrome", "true").equals("true", ignoreCase = true)

    fun enhanceBorderlessWindow(awtWindow: Window): Boolean {
        if (!isEnabled()) {
            lastStatus = "disabled-or-non-windows"
            return false
        }
        return runCatching {
            val ptr = Native.getWindowPointer(awtWindow)
            if (ptr == null || ptr == Pointer.NULL) {
                lastStatus = "no-hwnd"
                return false
            }
            val hwnd = WinDef.HWND(ptr)
            val user32 = User32.INSTANCE
            val oldStyle = user32.GetWindowLong(hwnd, WinUser.GWL_STYLE)
            val newStyle = oldStyle or
                WinUser.WS_THICKFRAME or
                WinUser.WS_MAXIMIZEBOX or
                WinUser.WS_MINIMIZEBOX or
                WinUser.WS_SYSMENU
            user32.SetWindowLong(hwnd, WinUser.GWL_STYLE, newStyle)
            user32.SetWindowPos(
                hwnd,
                null,
                0,
                0,
                0,
                0,
                SWP_NOMOVE or SWP_NOSIZE or SWP_NOZORDER or SWP_FRAMECHANGED
            )
            // Windows 11 rounded corners (best-effort, fails silently on Windows 10)
            runCatching {
                Dwmapi.INSTANCE?.DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE,
                    intArrayOf(DWMWCP_ROUND),
                    4
                )
            }
            lastStatus = "applied-thickframe-snap-dwm"
            true
        }.getOrElse {
            lastStatus = "fallback:${it.javaClass.simpleName}"
            false
        }
    }

    private val pendingNotificationClicks = ArrayDeque<Pair<Long, () -> Unit>>()
    private val clickLock = Any()

    /**
     * Lightweight AWT SystemTray registration (`Show`, `Ask StarX`, `Desktop alerts`, `Quit`) with graceful headless guard.
     * Supports native Windows 10/11 Action Center toast notifications via [showNotification].
     */
    fun installSystemTray(
        onShow: () -> Unit,
        onAskStarX: () -> Unit,
        onQuit: () -> Unit,
        alertsEnabled: Boolean = true,
        onToggleAlerts: (Boolean) -> Unit = {}
    ): TrayIcon? {
        if (GraphicsEnvironment.isHeadless() || !SystemTray.isSupported()) return null
        return runCatching {
            val img = BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB)
            val g = img.createGraphics()
            g.color = AwtColor(0x0A, 0x0D, 0x12)
            g.fillRoundRect(0, 0, 16, 16, 4, 4)
            g.color = AwtColor(0x4A, 0xDE, 0xA5)
            val xs = intArrayOf(8, 10, 14, 10, 8, 6, 2, 6)
            val ys = intArrayOf(2, 6, 8, 10, 14, 10, 8, 6)
            g.fillPolygon(xs, ys, 8)
            g.dispose()

            val alertsToggle = CheckboxMenuItem("Desktop alerts", alertsEnabled).apply {
                addItemListener { onToggleAlerts(state) }
            }
            val menu = PopupMenu().apply {
                add(MenuItem("Show StarX Flow").apply { addActionListener { onShow() } })
                add(MenuItem("Ask StarX Companion").apply { addActionListener { onAskStarX() } })
                add(alertsToggle)
                addSeparator()
                add(MenuItem("Quit").apply { addActionListener { onQuit() } })
            }
            val icon = TrayIcon(img, "StarX Flow — AI Business OS", menu).apply {
                isImageAutoSize = true
                addActionListener {
                    val action = synchronized(clickLock) {
                        val cutoff = System.currentTimeMillis() - 120_000L
                        while (pendingNotificationClicks.isNotEmpty() && pendingNotificationClicks.first().first < cutoff) {
                            pendingNotificationClicks.removeFirst()
                        }
                        if (pendingNotificationClicks.isNotEmpty()) pendingNotificationClicks.removeLast().second else null
                    }
                    if (action != null) action() else onShow()
                }
            }
            SystemTray.getSystemTray().add(icon)
            icon
        }.getOrNull()
    }

    /** Displays a native OS toast / Action Center notification through the registered tray icon. */
    fun showNotification(
        icon: TrayIcon?,
        title: String,
        body: String,
        messageType: TrayIcon.MessageType = TrayIcon.MessageType.INFO,
        onClick: (() -> Unit)? = null
    ): Boolean {
        if (icon == null || GraphicsEnvironment.isHeadless()) return false
        return runCatching {
            if (onClick != null) {
                synchronized(clickLock) {
                    if (pendingNotificationClicks.size >= 10) pendingNotificationClicks.removeFirst()
                    pendingNotificationClicks.addLast(System.currentTimeMillis() to onClick)
                }
            }
            val safeTitle = title.replace(Regex("[\\r\\n]+"), " ").trim().take(100).ifBlank { "StarX Flow" }
            val safeBody = body.replace(Regex("[\\r\\n]+"), " ").trim().take(240).ifBlank { "New workspace alert." }
            icon.displayMessage(safeTitle, safeBody, messageType)
            true
        }.getOrDefault(false)
    }
}

/**
 * Persists Windows desktop alert opt-in preference (`%USERPROFILE%/.starx-flow/desktop-alerts.txt`).
 */
object DesktopAlertPreferences {
    private val file: File by lazy {
        File(System.getProperty("user.home"), ".starx-flow/desktop-alerts.txt")
    }

    fun isEnabled(): Boolean = runCatching {
        if (!file.exists()) true else file.readText().trim().equals("true", ignoreCase = true)
    }.getOrDefault(true)

    fun setEnabled(enabled: Boolean) {
        runCatching {
            file.parentFile?.mkdirs()
            file.writeText(enabled.toString())
        }
    }
}

/**
 * Simple monitor-clamped local window geometry persistence (`%USERPROFILE%/.starx-flow/window-bounds.txt`).
 */
data class SavedWindowGeometry(
    val x: Int,
    val y: Int,
    val width: Int,
    val height: Int,
    val maximized: Boolean
)

object DesktopWindowGeometryStore {
    private val file: File by lazy {
        File(System.getProperty("user.home"), ".starx-flow/window-bounds.txt")
    }

    fun load(): SavedWindowGeometry? = runCatching {
        if (!file.exists()) return null
        val p = file.readText().trim().split(",")
        if (p.size != 5) return null
        val g = SavedWindowGeometry(p[0].toInt(), p[1].toInt(), p[2].toInt().coerceIn(820, 3840), p[3].toInt().coerceIn(600, 2160), p[4].toBoolean())
        // Clamp onto primary graphics device bounds so multi-monitor unplug never hides window offscreen!
        val b = GraphicsEnvironment.getLocalGraphicsEnvironment().maximumWindowBounds
        g.copy(
            x = g.x.coerceIn(b.x, (b.x + b.width - g.width).coerceAtLeast(b.x)),
            y = g.y.coerceIn(b.y, (b.y + b.height - g.height).coerceAtLeast(b.y))
        )
    }.getOrNull()

    fun save(g: SavedWindowGeometry) {
        runCatching {
            file.parentFile?.mkdirs()
            file.writeText("${g.x},${g.y},${g.width},${g.height},${g.maximized}")
        }
    }
}
