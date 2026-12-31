import com.google.firebase.crashlytics.buildtools.gradle.CrashlyticsExtension
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import java.util.Properties

plugins {
    alias(libs.plugins.kotlinMultiplatform)
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.composeMultiplatform)
    alias(libs.plugins.composeCompiler)
    alias(libs.plugins.googleServices) apply false
    alias(libs.plugins.firebaseCrashlytics) apply false
    alias(libs.plugins.firebasePerf) apply false
}

if (file("google-services.json").isFile) {
    apply(plugin = "com.google.gms.google-services")
    apply(plugin = "com.google.firebase.crashlytics")
    apply(plugin = "com.google.firebase.firebase-perf")
}

kotlin {
    androidTarget {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    listOf(
        iosX64(),
        iosArm64(),
        iosSimulatorArm64()
    ).forEach { iosTarget ->
        iosTarget.binaries.framework {
            baseName = "ComposeApp"
            isStatic = true
        }
    }

    sourceSets {
        commonMain.dependencies {
            implementation(libs.kotlinx.datetime)
            implementation(project(":shared"))
            implementation(project(":design-system"))
            implementation(project(":app-ui"))
            implementation(compose.runtime)
            implementation(compose.foundation)
            implementation(compose.material3)
            implementation(compose.materialIconsExtended)
            implementation(compose.ui)
            implementation(compose.components.resources)
            implementation(compose.components.uiToolingPreview)
            implementation(libs.koin.compose)
            implementation(libs.androidx.lifecycle.viewmodel)
            implementation(libs.androidx.lifecycle.runtime.compose)
            implementation(libs.coil.compose)
            implementation(libs.coil.network.ktor)
        }

        androidMain.dependencies {
            implementation(compose.preview)
            implementation(compose.uiTooling)
            implementation(libs.androidx.activity.compose)
            implementation(libs.androidx.core.ktx)
            implementation(libs.androidx.appcompat)
            implementation(libs.koin.android)
            implementation(project.dependencies.platform(libs.firebase.bom))
            implementation(libs.firebase.messaging)
            implementation(libs.firebase.crashlytics)
            implementation(libs.firebase.analytics)
            implementation(libs.firebase.perf)
            implementation(libs.firebase.config)
            implementation(libs.firebase.appcheck.playintegrity)
            implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
        }

        iosMain.dependencies {
        }

        commonTest.dependencies {
            implementation(libs.kotlin.test)
        }
    }
}

dependencies {
    debugImplementation(platform(libs.firebase.bom))
    debugImplementation(libs.firebase.appcheck.debug)
}

fun starxProp(name: String, fallback: String = ""): String {
    val envKey = name.replace(Regex("([a-z0-9])([A-Z])"), "$1_$2").replace('.', '_').uppercase()
    return (project.findProperty(name) as String?)?.trim().takeUnless { it.isNullOrEmpty() }
        ?: System.getenv(envKey)?.trim().takeUnless { it.isNullOrEmpty() }
        ?: System.getenv(name.replace('.', '_').uppercase())?.trim().takeUnless { it.isNullOrEmpty() }
        ?: fallback
}

fun quoted(v: String): String = "\"" + v.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "com.starxflow.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.starxflow.mobile"
        minSdk = 29
        targetSdk = 35
        versionCode = 12
        versionName = "1.1.2"

        // Environment injection (zero hardcoded prod Supabase URL/anon JWT in source)
        val envName = starxProp("starx.env", "dev")
        buildConfigField("String", "STARX_ENV", quoted(envName))
        buildConfigField("String", "STARX_API_BASE_URL", quoted(starxProp("starx.apiBaseUrl", "https://starx-flow.runs-on.dev")))
        buildConfigField("String", "STARX_SUPABASE_URL", quoted(starxProp("starx.supabaseUrl", "")))
        buildConfigField("String", "STARX_SUPABASE_ANON_KEY", quoted(starxProp("starx.supabaseAnonKey", "")))
    }

    val keystorePropertiesFile = rootProject.file("keystore.properties")
    val keystoreProperties = Properties().apply {
        if (keystorePropertiesFile.isFile) {
            val cleaned = keystorePropertiesFile.readText(Charsets.UTF_8).removePrefix("\uFEFF")
            load(cleaned.reader())
        }
    }

    signingConfigs {
        if (keystorePropertiesFile.isFile &&
            !keystoreProperties.getProperty("storeFile").isNullOrBlank()
        ) {
            create("release") {
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }

    val enableAbiSplits = project.hasProperty("starx.abiSplits")
    if (enableAbiSplits) {
        splits {
            abi {
                isEnable = true
                reset()
                include("arm64-v8a", "armeabi-v7a", "x86_64")
                isUniversalApk = false
            }
        }
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.findByName("release")
            extensions.findByType<CrashlyticsExtension>()?.apply {
                mappingFileUploadEnabled = file("google-services.json").isFile
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
