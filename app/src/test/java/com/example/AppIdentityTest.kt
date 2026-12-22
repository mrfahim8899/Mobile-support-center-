package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.ShopInfo
import com.example.model.AppRemoteSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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

  @Test
  fun customerAppUsesCurrentPublicShopContactDetailsByDefault() {
    val defaults = AppRemoteSettings()
    assertEquals("Mobile Support Centre", ShopInfo.SHOP_NAME)
    assertEquals("01789106501", ShopInfo.PHONE)
    assertEquals("01789106501", ShopInfo.WHATSAPP)
    assertEquals("S.D Arfa Center, Alhaj Kabir Ahmed Chowdhury Bazar, Pekua Pourashava, Pekua, Cox's Bazar, 1st Floor, Shop #39", ShopInfo.ADDRESS)
    assertEquals("mobilesupportcenter00@gmail.com", ShopInfo.EMAIL)
    assertEquals(ShopInfo.ADDRESS, defaults.store.address)
    assertEquals(ShopInfo.MAPS_URL, defaults.store.mapsUrl)
    assertFalse(ShopInfo.ADDRESS.contains("Pekua New Market", ignoreCase = true))
  }
}
