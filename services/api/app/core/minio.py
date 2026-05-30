from __future__ import annotations

import io
from typing import BinaryIO

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings

_s3_client = None


def get_s3_client():
    global _s3_client
    if _s3_client is None:
        protocol = "https" if settings.MINIO_USE_SSL else "http"
        _s3_client = boto3.client(
            "s3",
            endpoint_url=f"{protocol}://{settings.MINIO_ENDPOINT}",
            aws_access_key_id=settings.MINIO_ACCESS_KEY,
            aws_secret_access_key=settings.MINIO_SECRET_KEY,
            region_name="us-east-1",
        )
    return _s3_client


def bucket_name(suffix: str) -> str:
    return f"{settings.MINIO_BUCKET_PREFIX}-{suffix}"


def ensure_bucket(bucket: str) -> None:
    client = get_s3_client()
    try:
        client.head_bucket(Bucket=bucket)
    except ClientError:
        client.create_bucket(Bucket=bucket)


def upload_file(
    data: bytes | BinaryIO,
    object_key: str,
    bucket_suffix: str = "documents",
    content_type: str = "application/octet-stream",
) -> str:
    client = get_s3_client()
    bkt = bucket_name(bucket_suffix)
    ensure_bucket(bkt)

    if isinstance(data, bytes):
        data = io.BytesIO(data)

    client.upload_fileobj(
        data,
        bkt,
        object_key,
        ExtraArgs={"ContentType": content_type},
    )
    return object_key


def download_file(object_key: str, bucket_suffix: str = "documents") -> bytes:
    client = get_s3_client()
    bkt = bucket_name(bucket_suffix)
    response = client.get_object(Bucket=bkt, Key=object_key)
    return response["Body"].read()


def delete_file(object_key: str, bucket_suffix: str = "documents") -> None:
    client = get_s3_client()
    bkt = bucket_name(bucket_suffix)
    client.delete_object(Bucket=bkt, Key=object_key)


def generate_presigned_url(
    object_key: str,
    bucket_suffix: str = "documents",
    expiry: int = 3600,
) -> str:
    client = get_s3_client()
    bkt = bucket_name(bucket_suffix)
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": bkt, "Key": object_key},
        ExpiresIn=expiry,
    )
