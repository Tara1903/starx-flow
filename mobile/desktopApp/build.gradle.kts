import org.jetbrains.compose.desktop.application.dsl.TargetFormat
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import java.util.Properties

plugins {
    alias(libs.plugins.kotlinMultiplatform)
    alias(libs.plugins.composeMultiplatform)
    alias(libs.plugins.composeCompiler)
}

fun starxProp(name: String, fallback: String = ""): String {
    val envKey = name.replace(Regex("([a-z0-9])([A-Z])"), "$1_$2").replace('.', '_').uppercase()
    return (project.findProperty(name) as String?)?.trim().takeUnless { it.isNullOrEmpty() }
        ?: System.getenv(envKey)?.trim().takeUnless { it.isNullOrEmpty() }
        ?: System.getenv(name.replace('.', '_').uppercase())?.trim().takeUnless { it.isNullOrEmpty() }
        ?: fallback
}

val generateStarxEnvResource = tasks.register("generateStarxEnvResource") {
    val outDir = layout.buildDirectory.dir("generated/starxEnv")
    val envVal = starxProp("starx.env", "prod")
    val apiBaseUrlVal = starxProp("starx.apiBaseUrl", "https://starx-flow.runs-on.dev")
    val supabaseUrlVal = starxProp("starx.supabaseUrl", "")
    val supabaseAnonKeyVal = starxProp("starx.supabaseAnonKey", "")
    inputs.property("starx.env", envVal)
    inputs.property("starx.apiBaseUrl", apiBaseUrlVal)
    inputs.property("starx.supabaseUrl", supabaseUrlVal)
    inputs.property("starx.supabaseAnonKey", supabaseAnonKeyVal)
    outputs.dir(outDir)
    doLast {
        val dir = outDir.get().asFile
        dir.mkdirs()
        val props = Properties().apply {
            setProperty("starx.env", envVal)
            setProperty("starx.apiBaseUrl", apiBaseUrlVal)
            setProperty("starx.supabaseUrl", supabaseUrlVal)
            setProperty("starx.supabaseAnonKey", supabaseAnonKeyVal)
        }
        dir.resolve("starx-env.properties").bufferedWriter(Charsets.UTF_8).use { writer ->
            props.store(writer, "Generated build-time StarX Flow desktop config (gitignored)")
        }
    }
}

kotlin {
    jvm("desktop") {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    sourceSets {
        val desktopMain by getting {
            resources.srcDir(generateStarxEnvResource)
            dependencies {
                implementation(project(":shared"))
                implementation(project(":design-system"))
                implementation(project(":app-ui"))
                implementation(compose.desktop.currentOs)
                implementation(compose.material3)
                implementation(compose.materialIconsExtended)
                implementation(libs.kotlinx.coroutines.core)
                implementation(libs.kotlinx.datetime)
                implementation(libs.kotlinx.serialization.json)
                // Locally cached Apache-2.0 / LGPL-2.1 JNA for isolated Win32 Snap/style/tray interop (D-L10)
                implementation("net.java.dev.jna:jna:5.6.0")
                implementation("net.java.dev.jna:jna-platform:5.6.0")
                implementation("com.google.zxing:core:3.5.3")
                implementation("com.google.zxing:javase:3.5.3")
            }
        }
    }
}

compose.desktop {
    application {
        mainClass = "com.starxflow.desktop.MainKt"

        nativeDistributions {
            targetFormats(TargetFormat.Msi, TargetFormat.Exe, TargetFormat.Deb, TargetFormat.Dmg)
            // Stage 3 + Unified Auth critical runtime modules:
            // - jdk.unsupported: DataStore protobuf sun.misc.Unsafe
            // - jdk.httpserver: DesktopPkceLoopbackListener (com.sun.net.httpserver.HttpServer)
            // - java.net.http: java.net.http.HttpClient used by desktop host helpers
            modules("jdk.unsupported", "jdk.httpserver", "java.net.http")
            packageName = "StarXFlow"
            packageVersion = "1.1.0"
            description = "StarX Flow — AI Business Operating System"
            vendor = "StarX Flow"
            windows {
                menuGroup = "StarX Flow"
                upgradeUuid = "8d3e4f9a-5f24-4b02-9a17-7a1c0e482b12"
            }
            linux {
                packageName = "starx-flow"
            }
            macOS {
                bundleID = "com.starxflow.desktop"
            }
        }
    }
}
