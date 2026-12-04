<?php

require_once __DIR__ . "/_schema.php";

handleCorsPreflight();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    sendJsonResponse(405, ["success" => false, "message" => "Only POST method is allowed."]);
}

$userId = requireAuth($conn);
ensureReminderTables($conn);
$input = getJsonInput();

$title = trim($input["title"] ?? "");
$note = trim($input["note"] ?? "");
$dueDateRaw = trim($input["due_date"] ?? "");
$priority = strtoupper(trim($input["priority"] ?? "IMPORTANT"));
$source = strtoupper(trim($input["source"] ?? "MANUAL"));
$docId = isset($input["document_id"]) && intval($input["document_id"]) > 0 ? intval($input["document_id"]) : null;
$docTitle = trim($input["document_title"] ?? "");

if ($title === "" || $dueDateRaw === "") {
    sendJsonResponse(400, ["success" => false, "message" => "Title and due_date are required."]);
}

$dueTs = strtotime($dueDateRaw);
if ($dueTs === false) {
    sendJsonResponse(400, ["success" => false, "message" => "Invalid due_date format."]);
}
$dueSql = date("Y-m-d H:i:s", $dueTs);

if (!in_array($priority, ["IMPORTANT", "NORMAL", "LOW"])) {
    $priority = "IMPORTANT";
}
if (!in_array($source, ["MANUAL", "AI_DETECTED"])) {
    $source = "MANUAL";
}

try {
    $stmt = $conn->prepare("
        INSERT INTO reminders (user_id, document_id, document_title, title, note, due_date, priority, source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $docTitleParam = $docTitle !== "" ? $docTitle : null;
    $stmt->bind_param("iissssss", $userId, $docId, $docTitleParam, $title, $note, $dueSql, $priority, $source);
    $stmt->execute();
    $newId = $conn->insert_id;
    $stmt->close();

    insertSchedulesForReminder($conn, $newId, $userId, $dueSql, $source);

    sendJsonResponse(201, [
        "success" => true,
        "message" => "Reminder created and scheduled.",
        "reminder" => [
            "id" => $newId,
            "document_id" => $docId,
            "document_title" => $docTitleParam,
            "title" => $title,
            "note" => $note,
            "due_date" => date("Y-m-d\TH:i", $dueTs),
            "priority" => $priority,
            "source" => $source,
            "completed" => false,
            "created_at" => date("Y-m-d H:i:s"),
        ],
    ]);
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    sendJsonResponse(500, ["success" => false, "message" => "Failed to create reminder."]);
}
