package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
// API 35 is used here because this is a resource-name test, and it avoids
// depending on preview/minor SDK levels from the compile SDK configuration.
@Config(sdk = [35])
class AppIdentityTest {

  @Test
  fun appDisplaysConfiguredStoreName() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertEquals("Mobile Service Center", appName)
  }
}
