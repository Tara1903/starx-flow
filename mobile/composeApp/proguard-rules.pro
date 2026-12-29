# StarX Flow Android Release R8 / ProGuard Rules

# Preserve Kotlinx Serialization metadata & generated serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.Annotations**
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.starxflow.shared.**$$serializer { *; }
-keepclassmembers class com.starxflow.shared.** {
    *** Companion;
}
-keepclasseswithmembers class com.starxflow.shared.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep class com.starxflow.shared.domain.model.** { *; }
-keep class com.starxflow.shared.data.network.** { *; }
-keep class com.starxflow.shared.data.sync.** { *; }
-keep class com.starxflow.shared.auth.StoredSession** { *; }

# Keep Room KMP & SQLite bundled driver classes
-keep class androidx.room.** { *; }
-keep class androidx.sqlite.** { *; }
-keep class com.starxflow.shared.data.room.** { *; }
-dontwarn androidx.room.**

# Keep SQLDelight database schema & queries
-keep class com.starxflow.shared.database.** { *; }

# Keep Koin DI definitions
-keep class org.koin.** { *; }
-keep class com.starxflow.shared.di.** { *; }

# Keep Ktor engine & coroutines runtime
-keepclassmembers class io.ktor.** { *; }
-dontwarn io.ktor.**
-dontwarn kotlinx.atomicfu.**
-dontwarn org.slf4j.**

# Crashlytics line numbers and source files
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# App Check Debug factory reflection (only invoked when BuildConfig.DEBUG)
-dontwarn com.google.firebase.appcheck.debug.**
