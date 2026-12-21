<?php

// Only fixed event names and route labels belong in application security logs.
function securityEvent(string $event, string $action): void
{
    error_log(json_encode([
        "type" => "security", "event" => $event, "action" => $action,
        "time" => gmdate("c"),
    ]));
}

function checkMutation(string $action): void
{
    $origin = $_SERVER["HTTP_ORIGIN"] ?? null;
    $scheme = getenv("APP_ENV") === "production" ? "https" : "http";
    $expected = getenv("APP_ORIGIN") ?: $scheme . "://" . $_SERVER["HTTP_HOST"];
    if (($_SERVER["HTTP_X_MARKET"] ?? "") !== "1" ||
        ($origin !== null && $origin !== $expected) ||
        ($_SERVER["HTTP_SEC_FETCH_SITE"] ?? "same-origin") !== "same-origin") {
        securityEvent("csrf_rejected", $action);
        fail("Invalid request origin or missing header.", 403);
    }
    $type = explode(";", $_SERVER["CONTENT_TYPE"] ?? "")[0];
    if (strtolower(trim($type)) !== "application/json") {
        fail("Expected application/json.", 415);
    }
}

function clientAddress(): string
{
    $peer = $_SERVER["REMOTE_ADDR"] ?? "unknown";
    // Only the deployment's ingress may supply a forwarding header.
    if (getenv("RENDER_EXTERNAL_HOSTNAME") || getenv("TRUST_CADDY") === "1") {
        $chain = explode(",", $_SERVER["HTTP_X_FORWARDED_FOR"] ?? "");
        $nearest = trim(end($chain));
        if (filter_var($nearest, FILTER_VALIDATE_IP)) {
            return $nearest;
        }
    }
    return $peer;
}

// A conditional UPSERT makes the decision atomically across PHP workers.
// Keep counters outside the order transaction so rejected attempts still count.
function takeSlot(PDO $db, string $scope, string $subject, int $limit, int $now): int
{
    $key = hash("sha256", $scope . "\0" . $subject);
    $stmt = query($db, "INSERT INTO request_limits (bucket, hits, expires)
        VALUES (?, 1, ?)
        ON CONFLICT(bucket) DO UPDATE SET
          hits = CASE WHEN request_limits.expires <= ? THEN 1 ELSE request_limits.hits + 1 END,
          expires = CASE WHEN request_limits.expires <= ? THEN excluded.expires ELSE request_limits.expires END
        WHERE request_limits.expires <= ? OR request_limits.hits < CAST(? AS INTEGER)
        RETURNING expires", [$key, $now + 60, $now, $now, $now, $limit]);
    $allowed = $stmt->fetchColumn() !== false;
    $stmt->closeCursor();
    if ($allowed) return 0;
    $expiry = query($db, "SELECT expires FROM request_limits WHERE bucket=?", [$key])->fetchColumn();
    return max(1, (int)$expiry - $now);
}

function throttle(PDO $db, string $action, string $group, string $subject, int $limit): void
{
    $now = time();
    if ($group === "ip" && random_int(1, 50) === 1) {
        query($db, "DELETE FROM request_limits WHERE expires <= ?", [$now]);
    }
    $retry = takeSlot($db, "$action:$group", $subject, $limit, $now);
    if ($retry > 0) {
        header("Retry-After: " . $retry);
        securityEvent("rate_limited", $action);
        fail("Too many attempts. Try again in $retry seconds.", 429);
    }
}

function expiredSession(array $session, int $now): bool
{
    return isset($session["user"]) && (
        $now - ($session["last"] ?? 0) >= 1800 ||
        $now - ($session["started"] ?? 0) >= 28800
    );
}

function endSession(): void
{
    $_SESSION = [];
    setcookie(session_name(), "", [
        "expires" => 1, "path" => "/", "httponly" => true,
        "secure" => getenv("APP_ENV") === "production", "samesite" => "Lax",
    ]);
    session_destroy();
}
