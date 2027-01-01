"""Clave de la cuenta de servicio de Google en Secret Service. La clave viaja por tuberías."""

import sys

import gi

gi.require_version("Secret", "1")
from gi.repository import Secret

schema = Secret.Schema.new(
    "local.contentproducer.Google",
    Secret.SchemaFlags.NONE,
    {
        "brand": Secret.SchemaAttributeType.STRING,
        "property": Secret.SchemaAttributeType.STRING,
    },
)


def main():
    operation, brand, site = sys.argv[1:]
    attributes = {"brand": brand, "property": site}
    if operation == "get":
        key = Secret.password_lookup_sync(schema, attributes, None)
        if key:
            sys.stdout.write(key)
    elif operation == "store":
        key = sys.stdin.read().strip()
        if not key or not Secret.password_store_sync(
            schema,
            attributes,
            Secret.COLLECTION_DEFAULT,
            f"Content Producer · Google · {brand} · {site}",
            key,
            None,
        ):
            sys.exit(1)
    elif operation == "clear":
        Secret.password_clear_sync(schema, attributes, None)
    else:
        sys.exit(2)


if __name__ == "__main__":
    main()
