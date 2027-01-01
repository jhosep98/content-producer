"""Acceso a Secret Service de la sesión de escritorio. El token viaja por tuberías."""

import sys

import gi

gi.require_version("Secret", "1")
from gi.repository import Secret

schema = Secret.Schema.new(
    "local.contentproducer.Meta",
    Secret.SchemaFlags.NONE,
    {
        "brand": Secret.SchemaAttributeType.STRING,
        "page": Secret.SchemaAttributeType.STRING,
        "instagram": Secret.SchemaAttributeType.STRING,
    },
)


def main():
    operation, brand, page, instagram = sys.argv[1:]
    attributes = {"brand": brand, "page": page, "instagram": instagram}
    if operation == "get":
        token = Secret.password_lookup_sync(schema, attributes, None)
        if token:
            sys.stdout.write(token)
    elif operation == "store":
        token = sys.stdin.read().strip()
        if not token or not Secret.password_store_sync(
            schema,
            attributes,
            Secret.COLLECTION_DEFAULT,
            f"Content Producer · Meta · {brand} · {page}",
            token,
            None,
        ):
            sys.exit(1)
    elif operation == "clear":
        Secret.password_clear_sync(schema, attributes, None)
    else:
        sys.exit(2)


if __name__ == "__main__":
    main()
