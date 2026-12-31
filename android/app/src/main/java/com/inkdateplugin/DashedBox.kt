package com.inkdateplugin

import android.content.Context
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.view.View
import android.view.ViewGroup

/**
 * A dashed rectangle made of four thin views, one per side, inside [parent]. Moving or resizing
 * it only touches those thin strips, so the e-ink screen refreshes a few pixels around the
 * outline instead of the whole area: the same idea as the note's own dashed lasso.
 */
class DashedBox(ctx: Context, parent: ViewGroup) {
  companion object {
    const val T = 4          // strip thickness, px
    const val LINE = 2.5f    // dash thickness, px
    const val DASH = 12f
    const val GAP = 9f
  }

  private class Edge(ctx: Context, private val horizontal: Boolean) : View(ctx) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = 0xFF000000.toInt(); style = Paint.Style.STROKE; strokeWidth = LINE
      strokeCap = Paint.Cap.BUTT
      pathEffect = DashPathEffect(floatArrayOf(DASH, GAP), 0f)
    }
    override fun onDraw(canvas: Canvas) {
      if (horizontal) canvas.drawLine(0f, T / 2f, getWidth().toFloat(), T / 2f, paint)
      else canvas.drawLine(T / 2f, 0f, T / 2f, getHeight().toFloat(), paint)
    }
  }

  private val top = Edge(ctx, true)
  private val bottom = Edge(ctx, true)
  private val left = Edge(ctx, false)
  private val right = Edge(ctx, false)
  private val edges = listOf(top, bottom, left, right)

  var shown = false
    private set
  private var l = 0; private var t = 0; private var r = 0; private var b = 0
  /** Size the strips were laid out with; a pure move only translates them. */
  private var lw = -1; private var lh = -1; private var lx = 0; private var ly = 0

  init {
    for (e in edges) { e.setVisibility(View.INVISIBLE); parent.addView(e) }
  }

  /** Places the outline at the rectangle [l, t, r, b] in the parent's px. */
  fun show(l: Int, t: Int, r: Int, b: Int) {
    this.l = l; this.t = t; this.r = maxOf(r, l + 1); this.b = maxOf(b, t + 1)
    val w = this.r - this.l; val h = this.b - this.t
    if (w == lw && h == lh) {
      // Same size: move the four strips together, nothing is redrawn inside them.
      val dx = (this.l - lx).toFloat(); val dy = (this.t - ly).toFloat()
      for (e in edges) { e.setTranslationX(dx); e.setTranslationY(dy) }
    } else {
      lw = w; lh = h; lx = this.l; ly = this.t
      for (e in edges) { e.setTranslationX(0f); e.setTranslationY(0f) }
      layoutEdges()
    }
    if (!shown) { shown = true; for (e in edges) e.setVisibility(View.VISIBLE) }
  }

  fun hide() {
    if (!shown) return
    shown = false
    for (e in edges) e.setVisibility(View.INVISIBLE)
  }

  /** Called from the parent's onLayout too, so the strips survive a relayout. */
  fun layoutEdges() {
    if (lw < 0) return
    val x0 = lx; val y0 = ly; val x1 = lx + lw; val y1 = ly + lh; val h = T / 2
    top.layout(x0 - h, y0 - h, x1 + h, y0 - h + T)
    bottom.layout(x0 - h, y1 - h, x1 + h, y1 - h + T)
    left.layout(x0 - h, y0 - h, x0 - h + T, y1 + h)
    right.layout(x1 - h, y0 - h, x1 - h + T, y1 + h)
  }
}
