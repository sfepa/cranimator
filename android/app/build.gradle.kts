plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "md.cranimator.camera"
    compileSdk = 35

    defaultConfig {
        applicationId = "md.cranimator.camera"
        minSdk = 26
        targetSdk = 35
        versionCode = 11
        versionName = "1.5.1"
    }

    // The same key for every build, so a new version installs over the old one.
    // The workflow writes it from the ANDROID_KEYSTORE_B64 secret; without it the build falls back to the debug key.
    val ks = file("cranimator.jks")
    signingConfigs {
        create("cr") {
            storeFile = ks
            storePassword = "cranimator"
            keyAlias = "cranimator"
            keyPassword = "cranimator"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (ks.exists()) signingConfigs.getByName("cr") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    val cx = "1.4.1"
    implementation("androidx.camera:camera-core:$cx")
    implementation("androidx.camera:camera-camera2:$cx")
    implementation("androidx.camera:camera-lifecycle:$cx")
    implementation("androidx.camera:camera-view:$cx")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.annotation:annotation-experimental:1.4.1")
    implementation("org.java-websocket:Java-WebSocket:1.5.7")
}
