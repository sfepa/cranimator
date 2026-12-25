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
        versionCode = 8
        versionName = "1.4.0"
    }

    // The same key for every build, so a new version installs over the old one.
    // The workflow writes the key from the ANDROID_KEYSTORE_B64 secret and passes its passwords
    // from the ANDROID_KS_PASS and ANDROID_KEY_PASS secrets; without them the build falls back to the debug key.
    val ks = file("cranimator.jks")
    val ksPass = System.getenv("ANDROID_KS_PASS") ?: ""
    val keyPass = System.getenv("ANDROID_KEY_PASS") ?: ksPass
    val canSign = ks.exists() && ksPass.isNotEmpty()
    signingConfigs {
        create("cr") {
            storeFile = ks
            storePassword = ksPass
            keyAlias = "cranimator"
            keyPassword = keyPass
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (canSign) signingConfigs.getByName("cr") else signingConfigs.getByName("debug")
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
