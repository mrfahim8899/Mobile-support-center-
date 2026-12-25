package com.example

import com.example.data.ShopInfo
import com.example.model.AppRemoteSettings
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AppIdentityTest {

  @Test
  fun appDisplaysConfiguredStoreName() {
    // Read the Android string resource directly so this identity check stays a
    // plain JVM test and does not require Robolectric to download an Android SDK.
    val stringsFile = File("src/main/res/values/strings.xml")
    assertTrue("Android strings resource must exist: ${stringsFile.absolutePath}", stringsFile.isFile)

    val factory = DocumentBuilderFactory.newInstance()
    factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
    factory.setFeature("http://xml.org/sax/features/external-general-entities", false)
    factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false)
    val document = stringsFile.inputStream().use { factory.newDocumentBuilder().parse(it) }
    val appName = document.getElementsByTagName("string").let { nodes ->
      (0 until nodes.length)
        .map { nodes.item(it) }
        .first { it.attributes.getNamedItem("name")?.nodeValue == "app_name" }
        .textContent
    }

    assertEquals(ShopInfo.APP_NAME, appName)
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
  }
}
