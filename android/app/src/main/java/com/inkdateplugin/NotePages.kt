package com.inkdateplugin

import java.io.File
import java.io.RandomAccessFile

/**
 * The day each page of a .note was created on, read from the file itself: the notebook's index
 * (at the end of the file) lists its pages in order, and each page's own small block holds its
 * PAGEID, «P» followed by the date and time the page was made (P20260120…). That id never changes
 * when the page is edited later, so a page keeps the day it was first written on.
 *
 * Only the index and one short block per page are read; no strokes, no images. Plain JVM code.
 */
object NotePages {
  private val PAIR = Regex("<([^:<>]+):([^>]*)>")
  private const val MAX_BLOCK = 4 shl 20 // an index or page block is a few KB; refuse anything absurd

  /** yyyymmdd per page in notebook order ("" when a page has no usable id), or null if not a .note. */
  fun days(path: String): List<String>? {
    val f = File(path)
    if (!f.isFile || f.length() < 32) return null
    RandomAccessFile(f, "r").use { raf ->
      val size = raf.length()
      val head = ByteArray(24)
      raf.readFully(head)
      val h = String(head, Charsets.ISO_8859_1)
      if (h.substring(4, 16) != "SN_FILE_VER_" && !h.startsWith("SN_FILE_ASA_")) return null
      raf.seek(size - 4)
      val footer = block(raf, size, readInt(raf)) ?: return null
      val out = ArrayList<String>()
      for (m in PAIR.findAll(footer)) {
        if (!m.groupValues[1].startsWith("PAGE")) continue
        val addr = m.groupValues[2].trim().toLongOrNull() ?: continue
        val page = block(raf, size, addr)
        out.add(page?.let { dayOf(it) } ?: "")
      }
      return out
    }
  }

  private val FILE_ID = Regex("<FILE_ID:([^<>]{1,80})>")

  /**
   * The note's FILE_ID from its header, the first block of the file (a few hundred bytes). It is
   * written when the note is made and kept when the note is renamed or moved. Null if none.
   */
  fun fileId(path: String): String? {
    val f = File(path)
    if (!f.isFile || f.length() < 32) return null
    RandomAccessFile(f, "r").use { raf ->
      val head = ByteArray(24)
      raf.readFully(head)
      val h = String(head, Charsets.ISO_8859_1)
      if (h.substring(4, 16) != "SN_FILE_VER_") return null
      raf.seek(24)
      val n = readInt(raf)
      if (n <= 0 || n > 16384 || 28 + n > f.length()) return null
      val buf = ByteArray(n.toInt())
      raf.readFully(buf)
      return FILE_ID.find(String(buf, Charsets.ISO_8859_1))?.groupValues?.get(1)?.trim()?.takeIf { it.isNotEmpty() && it != "none" }
    }
  }

  /** The date in a page block's PAGEID, as yyyymmdd, if it is a real day. */
  fun dayOf(meta: String): String {
    val id = Regex("<PAGEID:P(\\d{8})").find(meta)?.groupValues?.get(1) ?: return ""
    val y = id.substring(0, 4).toInt()
    val m = id.substring(4, 6).toInt()
    val d = id.substring(6, 8).toInt()
    if (y < 2000 || m !in 1..12 || d < 1) return ""
    val len = when (m) { 2 -> if ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0) 29 else 28; 4, 6, 9, 11 -> 30; else -> 31 }
    return if (d <= len) id else ""
  }

  /** A block: 4-byte little-endian length, then that many bytes of «<KEY:VALUE>» text. */
  private fun block(raf: RandomAccessFile, size: Long, addr: Long): String? {
    if (addr <= 0 || addr + 4 > size) return null
    raf.seek(addr)
    val n = readInt(raf)
    if (n <= 0 || n > MAX_BLOCK || addr + 4 + n > size) return null
    val buf = ByteArray(n.toInt())
    raf.readFully(buf)
    return String(buf, Charsets.ISO_8859_1)
  }

  private fun readInt(raf: RandomAccessFile): Long {
    val b = ByteArray(4)
    raf.readFully(b)
    return (b[0].toLong() and 255) or ((b[1].toLong() and 255) shl 8) or ((b[2].toLong() and 255) shl 16) or ((b[3].toLong() and 255) shl 24)
  }
}
