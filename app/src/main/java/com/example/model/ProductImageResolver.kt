package com.example.model

/**
 * Reads product image URLs from both the current shared schema and legacy Admin
 * Panel field names. The first usable URL is the card image; remaining URLs are
 * retained as ordered fallbacks for broken/expired remote links.
 */
object ProductImageResolver {
    private val directImageKeys = listOf(
        "imageUrl", "imageURL", "image_url", "image", "img", "thumbnailUrl",
        "thumbnail", "photoUrl", "photoURL", "picture"
    )

    fun resolve(fields: Map<String, Any?>): List<String> {
        val candidates = mutableListOf<String>()
        directImageKeys.forEach { key -> collect(fields[key], candidates, allowNested = true) }
        listOf("images", "imageUrls", "gallery", "photos", "productImages").forEach { key ->
            collect(fields[key], candidates, allowNested = true)
        }
        return candidates.map(::normalizeImageSource)
            .filter { it.isNotBlank() && isSupportedImageSource(it) }
            .distinct()
    }

    /**
     * Older Admin entries sometimes contain protocol-relative or HTTP image URLs.
     * Upgrade those to HTTPS rather than enabling Android cleartext traffic globally.
     */
    private fun normalizeImageSource(raw: String): String {
        val value = raw.trim()
        return when {
            value.startsWith("//") -> "https:$value"
            value.startsWith("http://", ignoreCase = true) -> "https://" + value.substringAfter("://")
            else -> value
        }
    }

    private fun collect(value: Any?, output: MutableList<String>, allowNested: Boolean) {
        when (value) {
            is String -> output += value
            is Iterable<*> -> value.forEach { collect(it, output, allowNested = true) }
            is Array<*> -> value.forEach { collect(it, output, allowNested = true) }
            is Map<*, *> -> if (allowNested) {
                listOf("url", "src", "downloadURL", "downloadUrl", "imageUrl", "image").forEach { key ->
                    collect(value[key], output, allowNested = false)
                }
            }
        }
    }

    private fun isSupportedImageSource(value: String): Boolean {
        val normalized = value.trim().lowercase()
        return normalized.startsWith("https://") ||
            (normalized.startsWith("data:image/") && !normalized.startsWith("data:image/svg"))
    }
}
