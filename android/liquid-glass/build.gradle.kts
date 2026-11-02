plugins { id("com.android.library"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose") }
android {namespace="com.kyant.backdrop";compileSdk=36;defaultConfig{minSdk=21;consumerProguardFiles("consumer-rules.pro")};buildFeatures{compose=true};compileOptions{sourceCompatibility=JavaVersion.VERSION_17;targetCompatibility=JavaVersion.VERSION_17}}
kotlin{compilerOptions{jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17);freeCompilerArgs.add("-Xcontext-parameters")}}
dependencies{implementation("androidx.compose.foundation:foundation:1.10.3");implementation("androidx.compose.ui:ui:1.10.3");implementation("androidx.compose.ui:ui-graphics:1.10.3");api("io.github.kyant0:shapes:1.2.0")}
