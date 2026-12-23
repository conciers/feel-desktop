package `fun`.tryfeel.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Sign-in sessions, encrypted with a key that never leaves the phone's
 * keystore. Reads are synchronous because the first frame already has to know
 * whether somebody is signed in.
 */
class SecureStore(context: Context) {
    private val prefs = context.getSharedPreferences("secure", Context.MODE_PRIVATE)
    private val values = HashMap<String, String?>()

    @Synchronized
    fun get(key: String): String? = values.getOrPut(key) {
        val stored = prefs.getString(key, null) ?: return@getOrPut null
        runCatching { decrypt(key, stored) }
            // a key lost to a restored backup or a reset lock screen means signing in again
            .onFailure { Log.w("feel", "stored session is unreadable", it) }
            .getOrNull()
    }

    @Synchronized
    fun set(key: String, value: String?) {
        values[key] = value
        prefs.edit().apply {
            if (value == null) remove(key) else putString(key, encrypt(key, value))
        }.apply()
    }

    private fun secret(): SecretKey {
        val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).run {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build(),
            )
            generateKey()
        }
    }

    private fun encrypt(name: String, value: String): String {
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, secret())
        cipher.updateAAD(name.toByteArray())
        val sealed = cipher.doFinal(value.toByteArray())
        return Base64.encodeToString(byteArrayOf(cipher.iv.size.toByte()) + cipher.iv + sealed, Base64.NO_WRAP)
    }

    private fun decrypt(name: String, stored: String): String {
        val bytes = Base64.decode(stored, Base64.NO_WRAP)
        val ivEnd = 1 + bytes[0]
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, bytes, 1, bytes[0].toInt()))
        cipher.updateAAD(name.toByteArray())
        return String(cipher.doFinal(bytes, ivEnd, bytes.size - ivEnd))
    }

    private companion object {
        const val PROVIDER = "AndroidKeyStore"
        const val ALIAS = "feel-sessions"
        const val TRANSFORM = "AES/GCM/NoPadding"
    }
}
