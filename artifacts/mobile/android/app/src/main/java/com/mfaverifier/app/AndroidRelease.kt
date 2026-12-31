package com.mfaverifier.app

import java.io.File
import java.io.InputStream
import java.security.MessageDigest
import okhttp3.HttpUrl
import org.json.JSONArray

internal const val REPOSITORY = "Southertly/liubai-mfa"
private const val MAX_APK_SIZE = 512L * 1024 * 1024
private val versionTag = Regex("""v(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}""")
private val sha256 = Regex("sha256:[0-9a-fA-F]{64}")

internal data class AndroidRelease(val version: String, val size: Long, val digest: String?) {
  val page get() = "https://github.com/$REPOSITORY/releases/tag/v$version"
  val url get() = "https://github.com/$REPOSITORY/releases/download/v$version/Liubai-MFA-Android-$version.apk"

  fun newerThan(other: String): Boolean {
    val parts = other.split('.')
    for ((i, part) in version.split('.').withIndex()) {
      val difference = part.toInt() - parts[i].toInt()
      if (difference != 0) return difference > 0
    }
    return false
  }

  companion object {
    fun latest(releases: JSONArray, previous: AndroidRelease? = null): AndroidRelease? {
      var best = previous
      for (i in 0 until releases.length()) {
        val item = releases.optJSONObject(i) ?: continue
        if (item.opt("draft") != false || item.opt("prerelease") != false) continue
        val tag = item.optString("tag_name")
        if (!versionTag.matches(tag)) continue
        val version = tag.drop(1)
        val assets = item.optJSONArray("assets") ?: continue
        for (j in 0 until assets.length()) {
          val asset = assets.optJSONObject(j) ?: continue
          if (asset.optString("name") != "Liubai-MFA-Android-$version.apk" ||
              asset.optString("state") != "uploaded") continue
          val size = asset.optLong("size")
          if (size <= 0) continue
          val digest = asset.optString("digest").takeIf { size <= MAX_APK_SIZE && sha256.matches(it) }
          val candidate = AndroidRelease(version, size, digest?.substringAfter(':'))
          if (best == null || candidate.newerThan(best.version)) best = candidate
        }
      }
      return best
    }
  }
}

internal fun allowedAsset(url: HttpUrl): Boolean =
  url.isHttps && url.port == 443 && url.username.isEmpty() && url.password.isEmpty() &&
    url.host in setOf("release-assets.githubusercontent.com", "objects.githubusercontent.com")

internal class InvalidUpdate : Exception()

internal fun copyVerified(
  input: InputStream, destination: File, release: AndroidRelease, progress: (Int) -> Unit
) {
  val expected = release.digest ?: throw InvalidUpdate()
  val hash = MessageDigest.getInstance("SHA-256")
  var total = 0L
  var last = -1
  destination.outputStream().buffered().use { out ->
    val buffer = ByteArray(64 * 1024)
    while (true) {
      val count = input.read(buffer)
      if (count < 0) break
      total += count
      if (total > release.size) throw InvalidUpdate()
      hash.update(buffer, 0, count)
      out.write(buffer, 0, count)
      val percent = (100 * total / release.size).toInt()
      if (percent != last) progress(percent)
      last = percent
    }
  }
  val actual = hash.digest().joinToString("") { "%02x".format(it) }
  if (total != release.size || !actual.equals(expected, ignoreCase = true)) throw InvalidUpdate()
}
