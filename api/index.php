<?php
require __DIR__ . "/db.php";
require __DIR__ . "/catalog.php";
require __DIR__ . "/security.php";
header("Content-Type: application/json");
header("Cache-Control: no-store");
function reply(mixed $value, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($value);
    exit();
}
function fail(string $error, int $status = 400): never
{
    reply(["error" => $error], $status);
}
set_exception_handler(function (Throwable $e) {
    error_log(
        get_class($e) .
            " in " .
            basename($e->getFile()) .
            " line " .
            $e->getLine(),
    );
    fail("Request failed. Please try again.", 500);
});
$path = parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH);
$method = $_SERVER["REQUEST_METHOD"];
$db = connect();
if ($method === "GET") {
    if ($path === "/api/health") {
        // Check real catalog readiness without opening a session or exposing credentials.
        $ready = $db->query("SELECT 1 FROM products p JOIN offers o ON o.product=p.id LIMIT 1")->fetchColumn();
        if (!$ready) fail("Catalog unavailable",503);
        reply(["status"=>"ok","revision"=>getenv("RENDER_GIT_COMMIT") ?: getenv("APP_REVISION") ?: "local"]);
    }
    if ($path === "/api/store") {
        foreach (["q", "platform", "region", "genre", "sort", "max"] as $field) {
            if (isset($_GET[$field]) && !is_string($_GET[$field])) {
                fail("Invalid filter.");
            }
        }
        if (
            ($_GET["max"] ?? "") !== "" &&
            !preg_match('/^\d+(?:\.\d{1,2})?$/D', $_GET["max"])
        ) {
            fail("Invalid max price.");
        }
        if (!in_array($_GET["sort"] ?? "", ["", "relevance", "low", "high", "title"], true)) {
            fail("Invalid sort.");
        }
        $all = catalog($db);
        reply([
            "games" => search($all, $_GET),
            "platforms" => array_values(
                array_unique(array_column($all, "platform")),
            ),
            "regions" => array_values(
                array_unique(array_column($all, "region")),
            ),
        ]);
    }
    if ($path === "/api/home") {
        $banners = $db
            ->query(
                'SELECT b.label,b.art,p.title,p.id,p.platform,p.region,p.retail,MIN(o.cents) AS price FROM banners b
            JOIN products p ON p.id=b.product JOIN offers o ON o.product=p.id
            GROUP BY b.id,b.label,b.art,p.title,p.id,p.platform,p.region,p.retail ORDER BY b.id',
            )
            ->fetchAll();
        $popular = catalog($db);
        $deals = array_filter($popular, fn($g) => $g["price"] < 1000);
        reply([
            "banners" => $banners,
            "blocks" => [
                [
                    "title" => "Best sellers",
                    "games" => array_slice($popular, 0, 6),
                    "link" => "/store",
                ],
                [
                    "title" => "Under €10",
                    "games" => array_values($deals),
                    "link" => "/store?max=9.99",
                ],
            ],
        ]);
    }
    if (preg_match('~^/api/product/(\d+)$~', $path, $m)) {
        if (strlen($m[1]) > 10 || (int)$m[1] > 2147483647) {
            fail("Product not found", 404);
        }
        $game = query($db, "SELECT * FROM products WHERE id=?", [
            $m[1],
        ])->fetch();
        if (!$game) {
            fail("Product not found", 404);
        }
        $game["offers"] = query(
            $db,
            'SELECT o.id,o.cents,s.name,s.rating FROM offers o
            JOIN sellers s ON s.id=o.seller WHERE product=? ORDER BY cents',
            [$game["id"]],
        )->fetchAll();
        reply($game);
    }
}
// Only known session endpoints should challenge guests or require a CSRF header.
$sessionRoutes = [
    "GET" => ["/api/me", "/api/orders"],
    "POST" => ["/api/login", "/api/register", "/api/logout", "/api/checkout"],
];
if (!in_array($path, $sessionRoutes[$method] ?? [], true)) {
    fail("Unknown route", 404);
}
$action = basename($path);
if ($method === "POST") {
    checkMutation($action);
    if ($action !== "logout") {
        throttle($db, $action, "ip", clientAddress(), $action === "register" ? 20 : 60);
    }
}
session_start([
    "gc_maxlifetime" => 1800,
    "cookie_path" => "/",
    "use_only_cookies" => true,
    "cookie_httponly" => true,
    "cookie_samesite" => "Lax",
    "use_strict_mode" => true,
    "cookie_secure" => getenv("APP_ENV") === "production",
]);
if (expiredSession($_SESSION, time())) {
    securityEvent("session_expired", $action);
    endSession();
    if ($path === "/api/me" || $path === "/api/logout") reply(null);
    if (!in_array($action, ["login", "register"], true)) fail("Sign in to continue.", 401);
    session_start();
}
$user = $_SESSION["user"] ?? null;
if ($user) $_SESSION["last"] = time();
if ($method === "GET" && $path === "/api/me") {
    reply($user["email"] ?? null);
}
if ($method === "POST") {
    $input = json_decode(
        file_get_contents("php://input", false, null, 0, 8192),
        true,
    );
    if (!is_array($input)) {
        fail("Invalid request");
    }
    if ($path === "/api/logout") {
        endSession();
        securityEvent("logout", $action);
        reply(null);
    }
    if (in_array($path, ["/api/register", "/api/login"], true)) {
        if (!is_string($input["email"] ?? null)) {
            fail("Invalid email.");
        }
        $email = strtolower(trim($input["email"] ?? ""));
        $pass = $input["password"] ?? "";
        if (
            !filter_var($email, FILTER_VALIDATE_EMAIL) ||
            !is_string($pass) ||
            str_contains($pass, "\0") ||
            strlen($pass) < 8 ||
            strlen($pass) > 72
        ) {
            fail("Use a valid email and a password of 8–72 bytes.");
        }
        throttle($db, $action, "account", $email, $action === "register" ? 4 : 8);
        if ($path === "/api/register") {
            $id = bin2hex(random_bytes(16));
            $saved = query(
                $db,
                "INSERT INTO users VALUES (?,?,?) ON CONFLICT(email) DO NOTHING",
                [$id, $email, password_hash($pass, PASSWORD_DEFAULT)],
            );
            if (!$saved->rowCount()) {
                fail("Email already in use.", 409);
            }
        } else {
            $row = query($db, "SELECT * FROM users WHERE email=?", [
                $email,
            ])->fetch();
            if (!$row || !password_verify($pass, $row["password"])) {
                securityEvent("login_failed", $action);
                fail("Incorrect email or password.", 401);
            }
            $id = $row["id"];
        }
        session_regenerate_id(true);
        $_SESSION["started"] = $_SESSION["last"] = time();
        securityEvent("authenticated", $action);
        $_SESSION["user"] = compact("id", "email");
        reply($email);
    }
}
if (!$user) {
    fail("Sign in to continue.", 401);
}
if ($path === "/api/orders" && $method === "GET") {
    reply(
        query(
            $db,
            'SELECT r.id,r.created,i.code,i.cents,p.title,p.platform,p.region,s.name
        FROM orders r JOIN items i ON i.purchase=r.id JOIN offers o ON o.id=i.offer
        JOIN products p ON p.id=o.product JOIN sellers s ON o.seller=s.id
        WHERE r.buyer=? ORDER BY r.created DESC,r.id',
            [$user["id"]],
        )->fetchAll(),
    );
}
if ($path === "/api/checkout" && $method === "POST") {
    throttle($db, $action, "account", $user["id"], 20);
    // The session owns the order. The displayed account is a stale-page guard only.
    if (($input["expectedEmail"] ?? null) !== $user["email"]) {
        fail(
            "Your account changed. Reload and verify the account before paying.",
            409,
        );
    }
    $ids = $input["ids"] ?? [];
    $token = $input["token"] ?? "";
    if (
        !is_array($ids) ||
        !array_is_list($ids) ||
        !is_string($token) ||
        !$ids ||
        count($ids) > 30 ||
        !preg_match('/^[a-z0-9-]{16,64}$/i', $token)
    ) {
        fail("Invalid cart.");
    }
    foreach ($ids as $id) {
        if (!is_int($id)) {
            fail("Invalid offer.");
        }
    }
    if (count(array_unique($ids)) !== count($ids)) {
        fail("Duplicate offer.");
    }
    sort($ids, SORT_NUMERIC);
    $db->beginTransaction();
    $order = bin2hex(random_bytes(12));
    $saved = query(
        $db,
        "INSERT INTO orders VALUES (?,?,?,?) ON CONFLICT(buyer,token) DO NOTHING",
        [$order, $user["id"], $token, gmdate("c")],
    );
    if (!$saved->rowCount()) {
        $order = query($db, "SELECT id FROM orders WHERE buyer=? AND token=?", [
            $user["id"],
            $token,
        ])->fetchColumn();
        // Compare with the original receipt even if today's catalog price has changed.
        $original = query(
            $db,
            "SELECT offer,cents FROM items WHERE purchase=? ORDER BY offer",
            [$order],
        )->fetchAll();
        $originalIds = array_map("intval", array_column($original, "offer"));
        $originalTotal = array_sum(array_column($original, "cents"));
        if (
            $originalIds !== $ids ||
            $originalTotal !== ($input["total"] ?? null)
        ) {
            $db->rollBack();
            fail(
                "This checkout was already used for a different cart. Review your orders.",
                409,
            );
        }
    } else {
        $prices = [];
        $total = 0;
        foreach ($ids as $id) {
            $price = query($db, "SELECT cents FROM offers WHERE id=?", [
                $id,
            ])->fetchColumn();
            if (!$price) {
                $db->rollBack();
                fail("Offer no longer available.", 409);
            }
            $prices[$id] = (int) $price;
            $total += $price;
            $code =
                "DEMO-" .
                implode(
                    "-",
                    str_split(strtoupper(bin2hex(random_bytes(8))), 4),
                );
            query($db, "INSERT INTO items VALUES (?,?,?,?)", [
                $order,
                $id,
                $price,
                $code,
            ]);
        }
        if ($total !== ($input["total"] ?? null)) {
            securityEvent("price_conflict", $action);
            $db->rollBack();
            reply(
                [
                    "error" =>
                        "Prices changed. Check the updated total before paying again.",
                    "prices" => (object) $prices,
                ],
                409,
            );
        }
    }
    $db->commit();
    securityEvent("checkout_confirmed", $action);
    reply(["id" => $order]);
}
fail("Unknown route", 404);
