import org.jetbrains.compose.desktop.application.dsl.TargetFormat
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.kotlinMultiplatform)
    alias(libs.plugins.composeMultiplatform)
    alias(libs.plugins.composeCompiler)
}

kotlin {
    jvm("desktop") {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    sourceSets {
        val desktopMain by getting {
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
            }
        }
    }
}

compose.desktop {
    application {
        mainClass = "com.starxflow.desktop.MainKt"

        nativeDistributions {
            targetFormats(TargetFormat.Msi, TargetFormat.Exe, TargetFormat.Deb, TargetFormat.Dmg)
            // Stage 3 critical fix: DataStore protobuf requires sun.misc.Unsafe (`jdk.unsupported`)!
            // Without it, packaged StarXFlow.exe crashes on startup with NoClassDefFoundError.
            modules("jdk.unsupported")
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
