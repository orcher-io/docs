//! The samples for content/guides/security/payload-encryption.mdx.

// [start:basic]
use orcher_sdk::prelude::*;
use orcher_sdk::Encryption;

/// `key` is 32 random bytes from your secret store.
pub async fn client(key: &[u8; 32]) -> Result<Client> {
    Ok(Client::connect("http://localhost:50051")
        .await?
        .encryption(Encryption::new(*key)))
}

pub async fn worker(key: &[u8; 32]) -> Result<Worker> {
    Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .encryption(Encryption::new(*key))
        .build()
        .await
}
// [end:basic]

// [start:rotation]
/// Writes with the 2026 key and still reads what the 2025 key wrote.
pub fn rotated(current: [u8; 32], previous: [u8; 32]) -> Encryption {
    Encryption::new(current)
        .key_id("2026")
        .decryption_key("2025", previous)
}

pub async fn rotated_worker(encryption: Encryption) -> Result<Worker> {
    Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .encryption(encryption)
        .build()
        .await
}
// [end:rotation]

// [start:compression]
use orcher_sdk::Compression;

/// Payloads are compressed first and encrypted last.
pub async fn compressed_and_encrypted(encryption: Encryption) -> Result<Client> {
    Ok(Client::connect("http://localhost:50051")
        .await?
        .compression(Compression::Gzip)
        .encryption(encryption))
}
// [end:compression]

// [start:reject]
pub async fn strict_client(key: [u8; 32]) -> Result<Client> {
    Ok(Client::connect("http://localhost:50051")
        .await?
        .encryption(Encryption::new(key))
        .reject_unencrypted())
}

pub async fn strict_worker(key: [u8; 32]) -> Result<Worker> {
    Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .encryption(Encryption::new(key))
        .reject_unencrypted()
        .build()
        .await
}
// [end:reject]
