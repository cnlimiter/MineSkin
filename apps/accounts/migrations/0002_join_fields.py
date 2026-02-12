from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="yggdrasiltoken",
            name="join_expires_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(
            model_name="yggdrasiltoken",
            name="joined_server_id",
            field=models.CharField(blank=True, db_index=True, max_length=255, null=True),
        ),
        migrations.AddIndex(
            model_name="yggdrasiltoken",
            index=models.Index(fields=["joined_server_id", "join_expires_at"], name="idx_join_server_exp"),
        ),
    ]
