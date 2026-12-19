<?php
$path = parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH);
if (str_starts_with($path, "/api/")) {
    require __DIR__ . "/api/index.php";
} elseif (preg_match('~^/(art|assets)/[a-zA-Z0-9_.-]+$~', $path)) {
    return false;
} else {
    readfile(__DIR__ . "/dist/index.html");
}
