package com.mfaverifier.app

import java.io.File
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class AndroidReleaseTest {
  private val hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  private fun item(version: String, digest: String = "sha256:$hash"): JSONObject {
    val asset = JSONObject().put("name", "Liubai-MFA-Android-$version.apk")
      .put("size", 3).put("state", "uploaded").put("digest", digest)
      .put("browser_download_url", "https://example.org/other.apk")
    return JSONObject().put("tag_name", "v$version").put("draft", false)
      .put("prerelease", false).put("assets", JSONArray().put(asset))
  }

  @Test fun onlyStableAndroidReleasesInNumericOrder() {
    val page = JSONArray().put(item("2.0.0").put("draft", true))
      .put(item("3.0.0").put("prerelease", true))
      .put(item("4.0.0").put("tag_name", "windows-v4.0.0"))
      .put(item("5.0.0").put("tag_name", "v6.0.0"))
      .put(item("01.2.3")).put(item("1.10.0")).put(item("1.9.9"))
    val release = AndroidRelease.latest(page)!!
    assertTrue(release.newerThan("1.9.9"))
    assertFalse(release.newerThan("1.10.0"))
    assertFalse(release.newerThan("1.10.1"))
    assertEquals("https://github.com/Southertly/liubai-mfa/releases/download/v1.10.0/Liubai-MFA-Android-1.10.0.apk", release.url)
    assertEquals(release, AndroidRelease.latest(JSONArray().put(item("1.0.0")), release))
  }

  @Test fun missingDigestOnlyOffersReleasePage() {
    val next = AndroidRelease.latest(JSONArray().put(item("1.2.0", "md5:bad")))!!
    assertNull(next.digest)
    assertTrue(next.page.endsWith("/tag/v1.2.0"))
  }

  @Test fun redirectsRestrictedToGitHubAssets() {
    assertTrue(allowedAsset("https://release-assets.githubusercontent.com/file".toHttpUrl()))
    for (url in listOf("http://objects.githubusercontent.com/file", "https://objects.githubusercontent.com.evil.example/file",
      "https://objects.githubusercontent.com:8443/file", "https://x@objects.githubusercontent.com/file")) {
      assertFalse(allowedAsset(url.toHttpUrl()))
    }
  }

  @Test fun rejectCorruptionTruncationOrExcessBytes() {
    val release = AndroidRelease("1.3.0", 3, hash)
    val file = File.createTempFile("test", ".part")
    try {
      copyVerified("abc".byteInputStream(), file, release) {}
      assertEquals("abc", file.readText())
      for (body in listOf("abd", "ab", "abcd")) {
        assertThrows(InvalidUpdate::class.java) { copyVerified(body.byteInputStream(), file, release) {} }
      }
    } finally {
      file.delete()
    }
  }
}
