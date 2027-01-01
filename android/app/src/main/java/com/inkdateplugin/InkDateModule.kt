package com.inkdateplugin

import android.os.Environment
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

/**
 * React Native module "InkDate": draws the typeset date designs to PNG files and keeps the small
 * settings files.
 * Nothing runs unless the plugin asks; there is no background work.
 */
class InkDateModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

  private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "inkdate") }
  private val typefaces = HashMap<String, Typeface>()

  override fun getName() = "InkDate"

  override fun getConstants(): MutableMap<String, Any> =
    hashMapOf(
      "storage" to Environment.getExternalStorageDirectory().absolutePath,
    )

  /** Writes the bundled fonts once (base64 from JS) and loads them. */
  @ReactMethod
  fun prepareFonts(dir: String, fonts: ReadableMap, version: Double, promise: Promise) {
    worker.execute {
      try {
        val folder = File(dir, "fonts/v" + version.toInt())
        folder.mkdirs()
        val it = fonts.keySetIterator()
        while (it.hasNextKey()) {
          val name = it.nextKey()
          val file = File(folder, "$name.ttf")
          if (!file.exists() || file.length() == 0L) {
            val data = fonts.getString(name) ?: ""
            // Asked by name only: say the fonts must be sent (first run after an install).
            if (data.isEmpty()) { promise.resolve(false); return@execute }
            val bytes = Base64.decode(data, Base64.DEFAULT)
            val tmp = File(folder, "$name.tmp")
            FileOutputStream(tmp).use { out -> out.write(bytes) }
            tmp.renameTo(file)
          }
          if (!typefaces.containsKey(name)) typefaces[name] = Typeface.createFromFile(file)
        }
        promise.resolve(true)
      } catch (e: Throwable) {
        promise.reject("E_FONTS", e.message, e)
      }
    }
  }

  /**
   * Draws one design to a transparent PNG. Resolves {width, height}. The file name carries a hash
   * of everything drawn, so a PNG already there is the same picture: it is reused as it is, never
   * drawn or written again (a note may be reading it).
   */
  @ReactMethod
  fun renderDesign(specJson: String, outPath: String, promise: Promise) {
    worker.execute {
      try {
        val have = pngSize(File(outPath))
        if (have != null) {
          val r = Arguments.createMap()
          r.putInt("width", have.first); r.putInt("height", have.second)
          promise.resolve(r)
          return@execute
        }
        val o = JSONObject(specJson)
        val d = DateText(
          o.getString("weekday"), o.getString("wd3"), o.getString("day"), o.getString("month"),
          o.getString("mon"), o.getString("year"), o.getString("long"), o.getString("short"),
          o.getString("numeric"), o.optBoolean("monthFirst", false),
          o.optInt("monthNum", 1), o.optBoolean("yearFirst", false),
          o.optBoolean("numMonth", false), o.optString("mm", ""), o.optString("dm", ""),
          o.optString("nyear", ""), o.optString("sep", "/"),
        )
        val id = o.getString("design")
        val scale = o.optDouble("scale", 1.0).toFloat()
        val wd = o.optBoolean("showWeekday", true)
        val measure = CanvasGfx(typefaces, null)
        val size = DateDesigns.layout(measure, id, d, scale, wd)
        val bmp = Bitmap.createBitmap(maxOf(1, size.width), maxOf(1, size.height), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        DateDesigns.layout(CanvasGfx(typefaces, canvas), id, d, scale, wd)
        writePng(bmp, outPath)
        bmp.recycle()
        val r = Arguments.createMap()
        r.putInt("width", size.width); r.putInt("height", size.height)
        promise.resolve(r)
      } catch (e: Throwable) {
        promise.reject("E_RENDER", e.message, e)
      }
    }
  }

  @ReactMethod
  fun readText(path: String, promise: Promise) {
    worker.execute {
      try {
        val f = File(path)
        promise.resolve(if (f.exists()) f.readText(Charsets.UTF_8) else null)
      } catch (e: Throwable) { promise.resolve(null) }
    }
  }

  /** Atomic write: a crash never leaves half a settings file. */
  @ReactMethod
  fun writeText(path: String, text: String, promise: Promise) {
    worker.execute {
      try {
        val f = File(path)
        f.parentFile?.mkdirs()
        val tmp = File(path + ".tmp")
        tmp.writeText(text, Charsets.UTF_8)
        if (!tmp.renameTo(f)) { f.writeText(text, Charsets.UTF_8); tmp.delete() }
        promise.resolve(true)
      } catch (e: Throwable) { promise.resolve(false) }
    }
  }

  @ReactMethod
  fun fileExists(path: String, promise: Promise) {
    worker.execute { promise.resolve(try { File(path).exists() } catch (e: Throwable) { false }) }
  }

  /** "modified:size" of a file, or "" when it cannot be read: tells whether a note changed. */
  @ReactMethod
  fun fileStamp(path: String, promise: Promise) {
    worker.execute {
      promise.resolve(try { val f = File(path); if (f.exists()) "${f.lastModified()}:${f.length()}" else "" } catch (e: Throwable) { "" })
    }
  }

  /** Deletes the files of a folder whose names start with [prefix] (old previews). */
  @ReactMethod
  fun clearFiles(dir: String, prefix: String, promise: Promise) {
    worker.execute {
      try {
        File(dir).listFiles()?.forEach { if (it.isFile && it.name.startsWith(prefix)) it.delete() }
        promise.resolve(true)
      } catch (e: Throwable) { promise.resolve(false) }
    }
  }

  /**
   * The day each page was created on (yyyymmdd, comma-separated in page order, empty for a page
   * without one), read from the saved .note file. Resolves null when it is not a readable .note.
   */
  @ReactMethod
  fun pageDays(path: String, promise: Promise) {
    worker.execute {
      try {
        promise.resolve(NotePages.days(path)?.joinToString(","))
      } catch (e: Throwable) {
        promise.resolve(null)
      }
    }
  }

  /** The note's FILE_ID (from the first few hundred bytes of the file), or null. */
  @ReactMethod
  fun fileId(path: String, promise: Promise) {
    worker.execute {
      try {
        promise.resolve(NotePages.fileId(path))
      } catch (e: Throwable) {
        promise.resolve(null)
      }
    }
  }

  /** Width and height from a complete PNG's header, or null if the file is missing or not one. */
  private fun pngSize(f: File): Pair<Int, Int>? {
    if (!f.isFile || f.length() < 57) return null // signature + IHDR + IEND at the least
    return try {
      val h = ByteArray(24)
      f.inputStream().use { if (it.read(h) != 24) return null }
      val sig = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)
      if (!h.copyOfRange(0, 8).contentEquals(sig) || String(h, 12, 4, Charsets.US_ASCII) != "IHDR") return null
      fun int(at: Int) = ((h[at].toInt() and 255) shl 24) or ((h[at + 1].toInt() and 255) shl 16) or
        ((h[at + 2].toInt() and 255) shl 8) or (h[at + 3].toInt() and 255)
      val w = int(16); val hh = int(20)
      if (w in 1..20000 && hh in 1..20000) Pair(w, hh) else null
    } catch (e: Throwable) { null }
  }

  private fun writePng(bmp: Bitmap, outPath: String) {
    val out = File(outPath)
    out.parentFile?.mkdirs()
    val tmp = File(outPath + ".tmp")
    FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    if (!tmp.renameTo(out)) { out.delete(); tmp.renameTo(out) }
  }
}

/** [Gfx] on an Android Canvas; with a null canvas it only measures. */
class CanvasGfx(private val faces: Map<String, Typeface>, private val canvas: Canvas?) : Gfx {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  private val bounds = Rect()

  private fun use(font: String, size: Float): Paint {
    paint.typeface = faces[font] ?: Typeface.SERIF
    paint.textSize = size
    paint.style = Paint.Style.FILL
    return paint
  }

  override fun measure(font: String, size: Float, text: String) = use(font, size).measureText(text)

  override fun capHeight(font: String, size: Float): Float {
    use(font, size).getTextBounds("H", 0, 1, bounds)
    return -bounds.top.toFloat()
  }

  override fun ascent(font: String, size: Float) = -use(font, size).fontMetrics.ascent

  override fun text(x: Float, y: Float, text: String, font: String, size: Float, color: Int) {
    val c = canvas ?: return
    val p = use(font, size); p.color = color
    c.drawText(text, x, y, p)
  }

  override fun rect(l: Float, t: Float, r: Float, b: Float, color: Int) {
    val c = canvas ?: return
    paint.style = Paint.Style.FILL; paint.color = color
    c.drawRect(l, t, r, b, paint)
  }

  override fun roundRect(l: Float, t: Float, r: Float, b: Float, radius: Float, fill: Int?, stroke: Int?, strokeWidth: Float) {
    val c = canvas ?: return
    if (fill != null) {
      paint.style = Paint.Style.FILL; paint.color = fill
      c.drawRoundRect(RectF(l, t, r, b), radius, radius, paint)
    }
    if (stroke != null) {
      val h = strokeWidth / 2
      paint.style = Paint.Style.STROKE; paint.color = stroke; paint.strokeWidth = strokeWidth
      c.drawRoundRect(RectF(l + h, t + h, r - h, b - h), radius, radius, paint)
    }
  }
}
