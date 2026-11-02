plugins { id("com.android.application"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose") }
android {
 namespace = "fun.tryfeel.android"
 compileSdk = 36
 defaultConfig { applicationId = "fun.tryfeel.android"; minSdk = 26; targetSdk = 36; versionCode = 4; versionName = "0.3.1-lyrics" }
 buildFeatures { compose = true; buildConfig = true }
 compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }

 buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("debug") } }
 packaging { resources.excludes += setOf("META-INF/AL2.0", "META-INF/LGPL2.1") }
}
dependencies {
 implementation("androidx.activity:activity-compose:1.12.4")
 implementation("androidx.compose.ui:ui:1.10.3")
 implementation("androidx.compose.foundation:foundation:1.10.3")
 implementation("androidx.compose.material3:material3:1.4.0")
 implementation("androidx.compose.material:material-icons-extended:1.7.8")

 implementation(project(":liquid-glass"))
 implementation("com.squareup.okhttp3:okhttp:4.12.0")
 implementation("androidx.media3:media3-exoplayer:1.9.3")
 implementation("androidx.media3:media3-session:1.9.3")
 implementation("androidx.media3:media3-exoplayer-hls:1.9.3")
 implementation("androidx.media3:media3-datasource-okhttp:1.9.3")
 implementation("io.coil-kt:coil-compose:2.7.0")
 implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.4")
 testImplementation("junit:junit:4.13.2")
 testImplementation("org.json:json:20250517")
 testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
