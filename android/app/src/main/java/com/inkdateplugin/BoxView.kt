package com.inkdateplugin

import android.os.SystemClock
import android.view.MotionEvent
import android.view.ViewGroup
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

/**
 * Full-screen transparent layer for choosing where the date goes: a dashed box the size of the
 * date, dragged with the pen. The box is four thin strips ([DashedBox]) that only move (at most
 * every [FRAME_MS]), so the e-ink screen refreshes a few pixels around the outline. On pen-up it
 * sends one «InkDateBox» event with the box's top-left corner in screen px.
 */
class BoxView(private val ctx: ThemedReactContext) : ViewGroup(ctx) {
  companion object { const val FRAME_MS = 30L }

  private val box = DashedBox(ctx, this)
  private val loc = IntArray(2)
  // The box in this view's px.
  private var bx = 0f; private var by = 0f; private var bw = 0f; private var bh = 0f
  private var downX = 0f; private var downY = 0f; private var startX = 0f; private var startY = 0f
  private var active = false
  private var lastFrame = 0L
  private var pending = false
  private val tick = Runnable { pending = false; draw() }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) { box.layoutEdges() }

  /** [x, y, w, h] in screen px. */
  fun setBox(a: ReadableArray?) {
    if (a == null || a.size() < 4) return
    getLocationOnScreen(loc)
    bx = a.getDouble(0).toFloat() - loc[0]; by = a.getDouble(1).toFloat() - loc[1]
    bw = a.getDouble(2).toFloat(); bh = a.getDouble(3).toFloat()
    draw()
  }

  private fun draw() {
    lastFrame = SystemClock.uptimeMillis()
    box.show(bx.toInt(), by.toInt(), (bx + bw).toInt(), (by + bh).toInt())
  }

  private fun clampBox() {
    val w = getWidth().toFloat(); val h = getHeight().toFloat()
    if (w > 0) bx = bx.coerceIn(0f, maxOf(0f, w - bw))
    if (h > 0) by = by.coerceIn(0f, maxOf(0f, h - bh))
  }

  override fun onTouchEvent(e: MotionEvent): Boolean {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        active = true; downX = e.x; downY = e.y; startX = bx; startY = by
        return true
      }
      MotionEvent.ACTION_MOVE -> {
        if (!active) return false
        bx = startX + e.x - downX; by = startY + e.y - downY; clampBox()
        if (!pending) {
          val wait = FRAME_MS - (SystemClock.uptimeMillis() - lastFrame)
          if (wait <= 0) draw() else { pending = true; postDelayed(tick, wait) }
        }
        return true
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        if (!active) return false
        active = false
        bx = startX + e.x - downX; by = startY + e.y - downY; clampBox()
        removeCallbacks(tick); pending = false; draw()
        getLocationOnScreen(loc)
        val map = Arguments.createMap()
        map.putDouble("x", (bx + loc[0]).toDouble()); map.putDouble("y", (by + loc[1]).toDouble())
        try {
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("InkDateBox", map)
        } catch (t: Throwable) { }
        return true
      }
    }
    return false
  }
}

class BoxViewManager : SimpleViewManager<BoxView>() {
  override fun getName() = "InkDateBoxView"
  override fun createViewInstance(c: ThemedReactContext) = BoxView(c)

  @ReactProp(name = "box")
  fun setBox(v: BoxView, a: ReadableArray?) = v.setBox(a)
}
