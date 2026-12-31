package com.inkdateplugin

/**
 * The typeset date designs. Pure layout code: it only talks to [Gfx], so the
 * same code draws on an Android Canvas on the tablet and can be checked on a desktop.
 *
 * Every design is called twice: once to measure (drawing calls ignored) and once to draw.
 * Coordinates are page pixels; y values passed to [Gfx.text] are baselines.
 */
interface Gfx {
  fun measure(font: String, size: Float, text: String): Float
  fun capHeight(font: String, size: Float): Float
  fun ascent(font: String, size: Float): Float
  fun text(x: Float, y: Float, text: String, font: String, size: Float, color: Int)
  fun rect(l: Float, t: Float, r: Float, b: Float, color: Int)
  fun roundRect(l: Float, t: Float, r: Float, b: Float, radius: Float, fill: Int?, stroke: Int?, strokeWidth: Float)
}

/** The strings of one date, already in the user's order and in English. */
data class DateText(
  val weekday: String,   // Tuesday
  val wd3: String,       // Tue
  val day: String,       // 15
  val month: String,     // December
  val mon: String,       // Dec
  val year: String,      // 2026
  val long: String,      // 15 December 2026  |  December 15, 2026
  val short: String,     // 15 DEC 2026       |  DEC 15 2026
  val numeric: String,   // 15/12/2026
  val monthFirst: Boolean,
  val monthNum: Int = 1,           // 12
  val yearFirst: Boolean = false,  // order year, month, day
  val numMonth: Boolean = false,   // the month as a number in every design (then long/short are numeric)
  val mm: String = "",             // 01
  val dm: String = "",             // 04/01 (day and month in the user's order)
  val nyear: String = "",          // 2005 or 05
  val sep: String = "/",
) {
  /** Month and year as one label: «JAN 2005», or «01/2005» with numbers. */
  fun monthYear(upper: Boolean = true): String =
    if (numMonth) mm + sep + nyear else (if (upper) mon.uppercase() else mon) + " " + year
}

data class DesignSize(val width: Int, val height: Int)

object DateDesigns {
  const val BLACK = 0xFF000000.toInt()
  const val DARK = 0xFF9D9D9D.toInt()
  const val WHITE = 0xFFFFFFFF.toInt()

  const val SERIF = "serif"
  const val SERIF_BOLD = "serifBold"
  const val SERIF_ITALIC = "serifItalic"
  const val SANS = "sans"
  const val SANS_BOLD = "sansBold"
  const val MONO = "mono"
  const val MONO_BOLD = "monoBold"
  const val DISPLAY_ITALIC = "serifDisplayItalic"

  val IDS = listOf("classic", "theorem", "smallcaps", "framed", "margin", "title", "section", "roman", "minimal", "journal", "block", "leaf", "stamp", "mono", "heading")

  fun layout(g: Gfx, id: String, d: DateText, s: Float, weekday: Boolean): DesignSize = when (id) {
    "theorem" -> theorem(g, d, s, weekday)
    "smallcaps" -> smallcaps(g, d, s, weekday)
    "framed" -> framed(g, d, s, weekday)
    "margin" -> margin(g, d, s, weekday)
    "title" -> title(g, d, s, weekday)
    "section" -> section(g, d, s, weekday)
    "roman" -> roman(g, d, s, weekday)
    "minimal" -> minimal(g, d, s, weekday)
    "block" -> block(g, d, s, weekday)
    "journal" -> journal(g, d, s, weekday)
    "leaf" -> leaf(g, d, s, weekday)
    "stamp" -> stamp(g, d, s, weekday)
    "mono" -> mono(g, d, s, weekday)
    "heading" -> heading(g, d, s, weekday)
    else -> classic(g, d, s, weekday)
  }

  private fun tw(g: Gfx, f: String, size: Float, t: String, track: Float = 0f): Float =
    if (track == 0f) g.measure(f, size, t)
    else t.sumOf { g.measure(f, size, it.toString()).toDouble() }.toFloat() + track * maxOf(0, t.length - 1)

  private fun txt(g: Gfx, x: Float, y: Float, t: String, f: String, size: Float, c: Int, track: Float = 0f) {
    if (track == 0f) { g.text(x, y, t, f, size, c); return }
    var cx = x
    for (ch in t) {
      val one = ch.toString()
      g.text(cx, y, one, f, size, c)
      cx += g.measure(f, size, one) + track
    }
  }

  private fun sz(w: Float, h: Float) = DesignSize(Math.ceil(w.toDouble()).toInt(), Math.ceil(h.toDouble()).toInt())

  /** «Tuesday, 15 December 2026» — weekday in italic, like \today in a LaTeX header. */
  private fun classic(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 46f * s
    val t1 = if (wd) d.weekday + ", " else ""
    val w1 = tw(g, SERIF_ITALIC, fs, t1)
    val w = w1 + tw(g, SERIF, fs, d.long)
    val pad = 6f * s
    val base = pad + g.ascent(SERIF, fs)
    if (t1.isNotEmpty()) txt(g, pad, base, t1, SERIF_ITALIC, fs, BLACK)
    txt(g, pad + w1, base, d.long, SERIF, fs, BLACK)
    return sz(w + 2 * pad + 4f * s, fs * 1.35f + 2 * pad)
  }

  /** A LaTeX theorem: «Date.» in bold, the date itself in italic. */
  private fun theorem(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 40f * s; val pad = 6f * s
    val head = "Date. "
    val body = (if (wd) d.weekday + ", " else "") + d.long + "."
    val hw = tw(g, SERIF_BOLD, fs, head)
    val base = pad + g.ascent(SERIF, fs)
    txt(g, pad, base, head, SERIF_BOLD, fs, BLACK)
    txt(g, pad + hw, base, body, SERIF_ITALIC, fs, BLACK)
    return sz(hw + tw(g, SERIF_ITALIC, fs, body) + 2 * pad + 4f * s, fs * 1.35f + 2 * pad)
  }

  /** LaTeX small capitals: «Tuesday, 4 January 2005» with capitals and smaller capitals, letterspaced. */
  private fun smallcaps(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 42f * s; val sc = fs * 0.76f; val tr = 1.6f * s; val pad = 6f * s
    val text = (if (wd) d.weekday + ", " else "") + d.long
    // Each run is either a capital/digit/punctuation at full size or lowercase letters shown as small capitals.
    var w = 0f
    val runs = ArrayList<Triple<String, Float, Float>>() // text, size, x
    for (ch in text) {
      val small = ch.isLowerCase()
      val t = if (small) ch.uppercaseChar().toString() else ch.toString()
      val size = if (small) sc else fs
      runs.add(Triple(t, size, w))
      w += g.measure(SERIF, size, t) + tr
    }
    val base = pad + g.ascent(SERIF, fs)
    for ((t, size, x) in runs) g.text(pad + x, base, t, SERIF, size, BLACK)
    return sz(w + 2 * pad, fs * 1.35f + 2 * pad)
  }

  /** \fbox: the date in Computer Modern inside a thin square frame. */
  private fun framed(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 38f * s; val pad = 4f * s; val px = 18f * s; val py = 13f * s; val line = 1.6f * s
    val t1 = if (wd) d.weekday + ", " else ""
    val w1 = tw(g, SERIF_ITALIC, fs, t1)
    val w = w1 + tw(g, SERIF, fs, d.long)
    val ch = g.capHeight(SERIF, fs)
    val bw = w + 2 * px; val bh = ch + 2 * py + fs * 0.22f
    g.rect(pad, pad, pad + bw, pad + line, BLACK)
    g.rect(pad, pad + bh - line, pad + bw, pad + bh, BLACK)
    g.rect(pad, pad, pad + line, pad + bh, BLACK)
    g.rect(pad + bw - line, pad, pad + bw, pad + bh, BLACK)
    val base = pad + py + ch
    if (t1.isNotEmpty()) txt(g, pad + px, base, t1, SERIF_ITALIC, fs, BLACK)
    txt(g, pad + px + w1, base, d.long, SERIF, fs, BLACK)
    return sz(bw + 2 * pad, bh + 2 * pad)
  }

  /** \marginpar: a short right-aligned note in italic, with a thin rule along its right side. */
  private fun margin(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 30f * s; val big = 38f * s; val pad = 6f * s; val gap = 12f * s; val rule = 2f * s; val ruleGap = 14f * s
    val lines = ArrayList<Pair<String, Float>>()
    if (wd) lines.add(Pair(d.weekday, fs))
    if (d.numMonth) lines.add(Pair(d.numeric, big)) else {
      lines.add(Pair(if (d.monthFirst) d.month + " " + d.day else d.day + " " + d.month, big))
      lines.add(Pair(d.year, fs))
    }
    val width = lines.maxOf { tw(g, SERIF_ITALIC, it.second, it.first) }
    var y = pad
    lines.forEachIndexed { i, (t, size) ->
      y += (if (i == 0) 0f else gap) + g.capHeight(SERIF_ITALIC, size)
      txt(g, pad + width - tw(g, SERIF_ITALIC, size, t), y, t, SERIF_ITALIC, size, if (size == big) BLACK else DARK)
    }
    val x = pad + width + ruleGap
    g.rect(x, pad - 2f * s, x + rule, y + 8f * s, BLACK)
    return sz(x + rule + pad, y + 8f * s + pad)
  }

  /** A \maketitle block: the date centred between two rules, the weekday in italic below it. */
  private fun title(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val big = 42f * s; val small = 26f * s; val side = 28f * s; val pad = 4f * s; val rule = 1.4f * s
    val wBig = tw(g, SERIF, big, d.long)
    val wSmall = if (wd) tw(g, SERIF_ITALIC, small, d.weekday) else 0f
    val width = maxOf(wBig, wSmall) + 2 * side
    var y = pad
    g.rect(pad, y, pad + width, y + rule, BLACK)
    y += rule + 18f * s + g.capHeight(SERIF, big)
    txt(g, pad + (width - wBig) / 2, y, d.long, SERIF, big, BLACK)
    if (wd) {
      y += 12f * s + g.capHeight(SERIF_ITALIC, small)
      txt(g, pad + (width - wSmall) / 2, y, d.weekday, SERIF_ITALIC, small, DARK)
    }
    y += 18f * s
    g.rect(pad, y, pad + width, y + rule, BLACK)
    return sz(width + 2 * pad, y + rule + pad)
  }

  /** A \section heading: «§ 15 December 2026» in bold, the weekday in italic after it. */
  private fun section(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 42f * s; val small = 28f * s; val pad = 6f * s
    val head = "\u00A7 " + d.long
    val hw = tw(g, SERIF_BOLD, fs, head)
    val base = pad + g.ascent(SERIF_BOLD, fs)
    txt(g, pad, base, head, SERIF_BOLD, fs, BLACK)
    var width = hw
    if (wd) {
      val gap = 20f * s
      txt(g, pad + hw + gap, base, d.weekday, SERIF_ITALIC, small, DARK)
      width += gap + tw(g, SERIF_ITALIC, small, d.weekday) + 3f * s
    }
    return sz(width + 2 * pad, fs * 1.35f + 2 * pad)
  }

  /** Roman numerals, spaced like an inscription: XV · XII · MMXXVI, the weekday in small capitals above. */
  private fun roman(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val fs = 42f * s; val small = 18f * s; val pad = 6f * s; val tr = 1.5f * s; val gap = 16f * s; val dot = 2.6f * s
    val day = toRoman(d.day.toIntOrNull() ?: 1)
    // Numbers: the month in numerals too; names: the month's name in capitals.
    val month = if (d.numMonth) toRoman(d.monthNum) else d.month.uppercase()
    val year = toRoman(d.year.toIntOrNull() ?: 2000)
    val parts = when {
      d.yearFirst -> listOf(year, month, day)
      d.monthFirst -> listOf(month, day, year)
      else -> listOf(day, month, year)
    }
    val widths = parts.map { tw(g, SERIF, fs, it, tr) }
    val line = widths.sum() + (parts.size - 1) * (2 * gap)
    val ch = g.capHeight(SERIF, fs)
    var base = pad + ch
    var width = line
    if (wd) {
      val w = d.weekday.uppercase(); val wtr = 3f * s
      val ww = tw(g, SERIF, small, w, wtr)
      width = maxOf(width, ww)
      val sb = pad + g.capHeight(SERIF, small)
      txt(g, pad + (width - ww) / 2, sb, w, SERIF, small, DARK, wtr)
      base = sb + 16f * s + ch
    }
    var x = pad + (width - line) / 2
    parts.forEachIndexed { i, p ->
      txt(g, x, base, p, SERIF, fs, BLACK, tr)
      x += widths[i]
      if (i < parts.size - 1) {
        val cx = x + gap; val cy = base - ch * 0.42f
        g.roundRect(cx - dot, cy - dot, cx + dot, cy + dot, dot, BLACK, null, 0f)
        x += 2 * gap
      }
    }
    return sz(width + 2 * pad, base + pad + 4f * s)
  }

  fun toRoman(n: Int): String {
    val vals = intArrayOf(1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1)
    val syms = arrayOf("M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I")
    var v = n.coerceIn(1, 3999)
    val sb = StringBuilder()
    for (i in vals.indices) while (v >= vals[i]) { sb.append(syms[i]); v -= vals[i] }
    return sb.toString()
  }

  /** «15 dec 2026» in a plain sans, year in gray; the weekday small and lowercase above. */
  private fun minimal(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val big = 46f * s; val small = 20f * s; val pad = 6f * s; val tr = 1.5f * s
    // Names: «4 jan 2005» (year in gray). Numbers: «04/01/2005», or «2005/01/04» with the year first.
    val yearText = if (d.numMonth) d.nyear else d.year
    val main = when {
      d.numMonth && d.yearFirst -> d.sep + d.dm
      d.numMonth -> d.dm + d.sep
      d.monthFirst -> d.mon.lowercase() + " " + d.day + " "
      else -> d.day + " " + d.mon.lowercase() + " "
    }
    val mw = tw(g, SANS, big, main)
    val yw = tw(g, SANS, big, yearText)
    val wday = d.weekday.lowercase()
    var base = pad + g.capHeight(SANS, big)
    var width = mw + yw
    if (wd) {
      val wb = pad + g.capHeight(SANS, small)
      txt(g, pad, wb, wday, SANS, small, DARK, tr)
      base = wb + 14f * s + g.capHeight(SANS, big)
      width = maxOf(width, tw(g, SANS, small, wday, tr))
    }
    if (d.numMonth && d.yearFirst) {
      txt(g, pad, base, yearText, SANS, big, DARK)
      txt(g, pad + yw, base, main, SANS, big, BLACK)
    } else {
      txt(g, pad, base, main, SANS, big, BLACK)
      txt(g, pad + mw, base, yearText, SANS, big, DARK)
    }
    return sz(width + 2 * pad, base + pad + 4f * s)
  }

  /** A narrow centered block for the margin: weekday, a big thin number, a short rule, month and year. */
  private fun block(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val big = 88f * s; val lab = 15f * s; val tr = 3f * s; val pad = 6f * s
    val top = d.wd3.uppercase()
    val bottom = d.monthYear()
    val wTop = if (wd) tw(g, SANS_BOLD, lab, top, tr) else 0f
    val wBig = tw(g, SANS, big, d.day)
    val wBottom = tw(g, SANS_BOLD, lab, bottom, tr)
    val col = maxOf(wTop, wBig, wBottom, 60f * s)
    val cx = pad + col / 2
    var y = pad
    if (wd) {
      y += g.capHeight(SANS_BOLD, lab)
      txt(g, cx - wTop / 2, y, top, SANS_BOLD, lab, DARK, tr)
      y += 14f * s
    }
    y += g.capHeight(SANS, big)
    txt(g, cx - wBig / 2, y, d.day, SANS, big, BLACK)
    y += 14f * s
    g.rect(cx - 18f * s, y, cx + 18f * s, y + 2f * s, BLACK)
    y += 2f * s + 12f * s + g.capHeight(SANS_BOLD, lab)
    txt(g, cx - wBottom / 2, y, bottom, SANS_BOLD, lab, DARK, tr)
    return sz(col + 2 * pad, y + pad + 2f * s)
  }

  /** Big day number, a rule, then weekday over month and year. */
  private fun journal(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val big = 112f * s; val itSize = 40f * s; val sc = 26f * s
    val nw = tw(g, SERIF, big, d.day); val ch = g.capHeight(SERIF, big)
    val top = when {
      wd -> d.weekday
      d.numMonth -> d.mm + d.sep + d.nyear
      else -> d.month
    }
    val bot = when {
      wd -> if (d.numMonth) d.mm + d.sep + d.nyear else d.month.uppercase() + " " + d.year
      d.numMonth -> ""
      else -> d.year
    }
    val tr = 3f * s; val gap = 22f * s; val pad = 8f * s
    val rw = maxOf(tw(g, SERIF_ITALIC, itSize, top), tw(g, SERIF, sc, bot, tr))
    val base = pad + ch
    txt(g, pad, base, d.day, SERIF, big, BLACK)
    var x = pad + nw + gap
    g.rect(x, pad + 4f * s, x + 2f * s, base, BLACK)
    x += 2f * s + gap
    txt(g, x, pad + ch * 0.48f, top, SERIF_ITALIC, itSize, BLACK)
    txt(g, x, base, bot, SERIF, sc, DARK, tr)
    return sz(x + rw + pad + 6f * s, base + pad + 4f * s)
  }

  /** A tear-off calendar leaf: black band with month and year, big number, weekday below. */
  private fun leaf(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val w = 150f * s; val band = 40f * s; val h = (if (wd) 178f else 150f) * s; val pad = 4f * s
    val x0 = pad; val y0 = pad; val r = 10f * s
    g.roundRect(x0, y0, x0 + w, y0 + h, r, WHITE, BLACK, 3f * s)
    g.roundRect(x0, y0, x0 + w, y0 + band, r, BLACK, null, 0f)
    g.rect(x0, y0 + band - r, x0 + w, y0 + band, BLACK)
    val m = 22f * s; val mt = d.monthYear(); val mtr = 2.5f * s
    txt(g, x0 + (w - tw(g, SANS_BOLD, m, mt, mtr)) / 2, y0 + band / 2 + g.capHeight(SANS_BOLD, m) / 2, mt, SANS_BOLD, m, WHITE, mtr)
    val big = 84f * s
    txt(g, x0 + (w - tw(g, SERIF, big, d.day)) / 2, y0 + band + 12f * s + g.capHeight(SERIF, big), d.day, SERIF, big, BLACK)
    if (wd) {
      // Long weekdays (WEDNESDAY) lose tracking first, then size, to stay inside the leaf.
      val t = d.weekday.uppercase(); val room = w - 20f * s
      var f = 17f * s; var tr = 3f * s
      while (tw(g, SANS_BOLD, f, t, tr) > room && tr > 0.6f * s) tr -= 0.5f * s
      val tw0 = tw(g, SANS_BOLD, f, t, tr)
      if (tw0 > room) f *= room / tw0
      txt(g, x0 + (w - tw(g, SANS_BOLD, f, t, tr)) / 2, y0 + h - 14f * s, t, SANS_BOLD, f, DARK, tr)
    }
    return sz(w + 2 * pad, h + 2 * pad)
  }

  /** A rubber stamp: typewriter capitals in a rounded frame. */
  private fun stamp(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val f = 34f * s; val tr = 4f * s
    val parts = ArrayList<Pair<String, Int>>()
    if (wd) parts.add(Pair(d.wd3.uppercase() + "  ", DARK))
    parts.add(Pair(d.short, BLACK))
    val w = parts.sumOf { (tw(g, MONO_BOLD, f, it.first, tr) + tr).toDouble() }.toFloat() - tr
    val px = 22f * s; val py = 14f * s; val ch = g.capHeight(MONO_BOLD, f)
    val bw = w + 2 * px; val bh = ch + 2 * py; val pad = 4f * s
    g.roundRect(pad, pad, pad + bw, pad + bh, 8f * s, null, BLACK, 3f * s)
    var x = pad + px
    for ((t, c) in parts) { txt(g, x, pad + py + ch, t, MONO_BOLD, f, c, tr); x += tw(g, MONO_BOLD, f, t, tr) + tr }
    return sz(bw + 2 * pad, bh + 2 * pad)
  }

  /** Numbers in typewriter type over a rule, weekday small and gray. */
  private fun mono(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val f = 44f * s; val gf = 26f * s; val ch = g.capHeight(MONO, f); val pad = 6f * s
    val main = if (d.numMonth) d.numeric else d.short
    val w = tw(g, MONO, f, main)
    val tail = "  " + d.weekday.lowercase()
    val extra = if (wd) tw(g, MONO, gf, tail) else 0f
    val width = w + extra + 2 * pad
    val base = pad + ch
    txt(g, pad, base, main, MONO, f, BLACK)
    if (wd) txt(g, pad + w, base, tail, MONO, gf, DARK)
    g.rect(pad, base + 12f * s, width - pad, base + 14f * s, BLACK)
    return sz(width, ch + 18f * s + 2 * pad)
  }

  /** A page heading: large italic day, month and year at the right, long rule under it. */
  private fun heading(g: Gfx, d: DateText, s: Float, wd: Boolean): DesignSize {
    val f = 64f * s; val gf = 30f * s
    val main = when {
      d.numMonth && wd -> d.weekday
      d.numMonth -> d.dm
      wd -> d.weekday + " " + d.day
      d.monthFirst -> d.month + " " + d.day
      else -> d.day + " " + d.month
    }
    val sub = when {
      d.numMonth && wd -> d.numeric
      d.numMonth -> d.nyear
      wd -> d.month + " " + d.year
      else -> d.year
    }
    val ch = g.capHeight(DISPLAY_ITALIC, f); val gap = 18f * s; val pad = 6f * s
    val width = maxOf(560f * s, tw(g, DISPLAY_ITALIC, f, main) + gap + tw(g, SERIF, gf, sub)) + 2 * pad
    val base = pad + ch
    txt(g, pad, base, main, DISPLAY_ITALIC, f, BLACK)
    txt(g, width - pad - tw(g, SERIF, gf, sub), base, sub, SERIF, gf, DARK)
    g.rect(pad, base + 16f * s, width - pad, base + 17.5f * s, BLACK)
    return sz(width, ch + 26f * s + 2 * pad)
  }
}
