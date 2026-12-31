package com.mfaverifier.app

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class AndroidUpdatePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(AndroidUpdateModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

class UpdateFileProvider : FileProvider()

// Isolated client: no account fields, shared cookies, arbitrary URLs or paths cross the bridge.
class AndroidUpdateModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val client = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
    .connectTimeout(10, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS)
    .callTimeout(10, TimeUnit.MINUTES).build()
  private val worker = Executors.newSingleThreadExecutor()
  private val generation = AtomicInteger()
  private val directory = File(context.cacheDir, "android-updates")
  private val apk = File(directory, "update.apk")
  private var available: AndroidRelease? = null
  private var verified = false

  override fun getName() = "AndroidUpdate"
  override fun getConstants(): Map<String, Any> = mapOf("version" to BuildConfig.VERSION_NAME)

  @ReactMethod fun cancel() {
    generation.incrementAndGet()
    client.dispatcher.cancelAll()
  }

  override fun invalidate() {
    cancel()
    worker.shutdown()
    super.invalidate()
  }

  private fun runTask(promise: Promise, block: (Int) -> Any) {
    val id = generation.get()
    worker.execute {
      try {
        requireActive(id)
        val result = block(id)
        requireActive(id)
        promise.resolve(result)
      } catch (error: Exception) {
        val code = when {
          id != generation.get() -> "CANCELLED"
          error is InvalidUpdate -> "INVALID_APK"
          else -> "UPDATE_FAILED"
        }
        promise.reject(code, code)
      }
    }
  }

  private fun requireActive(id: Int) {
    if (id != generation.get()) throw IOException()
  }

  private fun request(url: String) = Request.Builder().url(url)
    .header("User-Agent", "Liubai-MFA-Android").build()

  @ReactMethod fun check(promise: Promise) = runTask(promise) { id ->
    available = null
    verified = false
    apk.delete()
    var latest: AndroidRelease? = null
    var page = 1
    do {
      requireActive(id)
      val url = "https://api.github.com/repos/$REPOSITORY/releases?per_page=100&page=$page"
      val call = client.newCall(request(url))
      call.timeout().timeout(15, TimeUnit.SECONDS)
      val releases = call.execute().use { response ->
        check(response.code == 200)
        val body = checkNotNull(response.body)
        if (body.source().request(8L * 1024 * 1024)) throw IOException()
        JSONArray(body.string())
      }
      latest = AndroidRelease.latest(releases, latest)
      page++
    } while (releases.length() == 100)
    val next = latest?.takeIf { it.newerThan(BuildConfig.VERSION_NAME) }
    available = next
    Arguments.createMap().apply {
      putString("status", when {
        latest == null -> "unpublished"
        next == null -> "current"
        else -> "available"
      })
      if (next != null) {
        putString("version", next.version)
        putString("page", next.page)
        putDouble("size", next.size.toDouble())
        putBoolean("downloadable", next.digest != null)
      }
    }
  }

  @ReactMethod fun download(promise: Promise) = runTask(promise) { id ->
    val release = checkNotNull(available)
    checkNotNull(release.digest)
    directory.mkdirs()
    verified = false
    apk.delete()
    val partial = File(directory, "download.part")
    try {
      var req = request(release.url)
      for (hop in 0..4) {
        requireActive(id)
        client.newCall(req).execute().use { response ->
          if (response.isRedirect) {
            val target = req.url.resolve(checkNotNull(response.header("Location"))) ?: throw IOException()
            if (!allowedAsset(target)) throw InvalidUpdate()
            req = request(target.toString())
          } else {
            check(response.code == 200)
            val body = checkNotNull(response.body)
            if (body.contentLength() >= 0 && body.contentLength() != release.size) throw InvalidUpdate()
            copyVerified(body.byteStream(), partial, release) { percent ->
              requireActive(id)
              context.emitDeviceEvent("AndroidUpdateProgress", percent)
            }
            requireActive(id)
            check(partial.renameTo(apk))
            verifyPackage(release)
            requireActive(id)
            verified = true
            return@runTask true
          }
        }
      }
      throw IOException()
    } finally {
      partial.delete()
      if (!verified) apk.delete()
    }
  }

  @Suppress("DEPRECATION")
  private fun verifyPackage(release: AndroidRelease) {
    val pm = context.packageManager
    val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    val candidate = pm.getPackageArchiveInfo(apk.path, flags) ?: throw InvalidUpdate()
    val installed = pm.getPackageInfo(context.packageName, flags)
    fun signers(info: PackageInfo) = if (Build.VERSION.SDK_INT >= 28)
      info.signingInfo?.apkContentsSigners else info.signatures
    fun code(info: PackageInfo) = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    val trusted = signers(installed)
    if (candidate.packageName != installed.packageName || candidate.versionName != release.version ||
        code(candidate) <= code(installed) || trusted.isNullOrEmpty() ||
        !trusted.contentEquals(signers(candidate))) throw InvalidUpdate()
  }

  @ReactMethod fun install(promise: Promise) = runTask(promise) { id ->
    val release = checkNotNull(available)
    if (!verified || apk.length() != release.size) throw InvalidUpdate()
    verifyPackage(release)
    val activity = checkNotNull(context.currentActivity)
    requireActive(id)
    if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
      activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.packageName)))
      "permission"
    } else {
      val uri = FileProvider.getUriForFile(context, context.packageName + ".updates", apk)
      activity.startActivity(Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      "installer"
    }
  }
}
