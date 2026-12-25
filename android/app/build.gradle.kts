import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The website and the app share one version number, in package.json.
// The settings below can be replaced with -P for tests, for example -Psite=http://localhost:3100.
fun setting(name: String, fallback: String) = (findProperty(name) as String?) ?: fallback
val version = setting("appVersion", (JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<*, *>)["version"] as String)
val (major, minor, patch) = version.split(".").map { it.toInt() }
val key = System.getenv("ANDROID_KEYSTORE")

android {
    namespace = "ke.sautibiz"
    compileSdk = 35

    defaultConfig {
        applicationId = "ke.sautibiz"
        minSdk = 26
        targetSdk = 35
        versionName = version
        versionCode = major * 10_000 + minor * 100 + patch
        buildConfigField("String", "SITE", "\"${setting("site", "https://sautibiz.rauell.workers.dev")}\"")
        buildConfigField("String", "UPDATES", "\"${setting("updates", "https://github.com/rauell1/sautibiz/releases/latest/download/update.json")}\"")
    }
    buildFeatures { buildConfig = true }

    signingConfigs {
        if (key != null) create("release") {
            storeFile = file(key)
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias = "sautibiz"
            keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint { warningsAsErrors = false; abortOnError = true }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime:2.10.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
