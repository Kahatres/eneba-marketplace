<?php
$path = parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH);
if ($path === "/api" || str_starts_with($path, "/api/")) {
    require __DIR__ . "/api/index.php";
    return;
}
if (PHP_SAPI === "cli-server" && preg_match('~^/(art|assets)/[a-zA-Z0-9_.-]+$~D', $path)) {
    return false;
}

// Serve the React shell even for missing pages, preserving the HTTP status.
$found = in_array($path, ["/", "/store", "/saved", "/cart", "/checkout", "/orders", "/login", "/register"], true);
if (preg_match('~^/product/([0-9]{1,10})$~D', $path, $match) && (int)$match[1] <= 2147483647) {
    require __DIR__ . "/api/db.php";
    $found = (bool) query(connect(), "SELECT 1 FROM products WHERE id=?", [$match[1]])->fetchColumn();
}
if (!$found) {
    http_response_code(404);
}
readfile(__DIR__ . "/dist/index.html");
