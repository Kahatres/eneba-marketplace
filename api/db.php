<?php
function connect(): PDO
{
    $db = new PDO(
        getenv("DB_DSN") ?: "sqlite:" . __DIR__ . "/../local.sqlite",
        getenv("DB_USER") ?: null,
        getenv("DB_PASSWORD") ?: null,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ],
    );
    if ($db->getAttribute(PDO::ATTR_DRIVER_NAME) === "sqlite") {
        $db->exec("PRAGMA foreign_keys=ON");
    }
    return $db;
}
function query(PDO $db, string $sql, array $args = []): PDOStatement
{
    $stmt = $db->prepare($sql);
    $stmt->execute($args);
    return $stmt;
}
