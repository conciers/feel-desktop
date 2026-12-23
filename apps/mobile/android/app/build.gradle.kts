import groovy.json.JsonSlurper
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val repo = rootDir.resolve("../../..")
val feelVersion = (JsonSlurper().parse(repo.resolve("package.json")) as Map<*, *>)["version"] as String
val webAssets = layout.buildDirectory.dir("generated/web")

android {
    namespace = "fun.tryfeel.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "fun.tryfeel.android"
        minSdk = 29
        targetSdk = 36
        // 0.2.63 -> 2063, always above the versionCode 4 of the old native app
        versionCode = feelVersion.substringBefore("-").split(".").map(String::toInt)
            .let { (major, minor, patch) -> major * 1_000_000 + minor * 1_000 + patch }
        versionName = feelVersion
    }

    buildFeatures { buildConfig = true }

    // a real release key comes from the environment, without one the release
    // build is signed with the debug key so it can still be installed by hand
    val keystore = System.getenv("FEEL_ANDROID_KEYSTORE")
    if (keystore != null) {
        signingConfigs.create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("FEEL_ANDROID_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("FEEL_ANDROID_KEY_ALIAS")
            keyPassword = System.getenv("FEEL_ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (keystore != null) "release" else "debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDir(webAssets)
    packaging { resources.excludes += "META-INF/**" }
}

kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }

dependencies {
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
}

// `pnpm mobile:build` writes the screens and the youtube worker first
val copyWebAssets by tasks.registering(Sync::class) {
    val dist = file("../../dist")
    val worker = file("../../dist-worker/worker.js")
    doFirst {
        check(dist.resolve("index.html").isFile && worker.isFile) {
            "The phone screens are not built yet. Run `pnpm mobile:build` in the repository root first."
        }
    }
    from(dist) { into("web") }
    from(worker)
    into(webAssets)
}
tasks.named("preBuild") { dependsOn(copyWebAssets) }
